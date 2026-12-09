import { beforeEach, describe, expect, it } from 'vitest';
import { createMockRepositories, LEGACY_KEY_V1, STORAGE_KEY, type KeyValueStorage } from '../../src/data/mock/mockRepositories';
import { createMemoryImageStore, type ImageStore } from '../../src/data/mock/imageStore';
import { StorageFullError, StorageReadOnlyError } from '../../src/data/errors';

class MemoryStorage implements KeyValueStorage {
  map = new Map<string, string>();
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}

let storage: MemoryStorage;
let images: ImageStore;
beforeEach(() => {
  storage = new MemoryStorage();
  images = createMemoryImageStore();
});
const make = () => createMockRepositories({ storage, images });

describe('仮データのリポジトリ', () => {
  it('はじめて開くと見本のデータが入り、保存される', async () => {
    const r = make();
    expect((await r.activity.listRecords()).length).toBeGreaterThan(10);
    expect(storage.getItem(STORAGE_KEY)).toBeTruthy();
  });
  it('名鑑の検索：カタカナで探しても、ひらがなの読みに当たる', async () => {
    const r = make();
    const groups = await r.directory.listGroups({ q: 'ネオン' });
    expect(groups.map((g) => g.id)).toEqual(['g3']);
  });
  it('名鑑の地域：岐阜だけ', async () => {
    const r = make();
    const groups = await r.directory.listGroups({ prefectureId: 'gifu' });
    expect(groups.every((g) => g.prefectureId === 'gifu')).toBe(true);
    const members = await r.directory.listMembers({ prefectureId: 'gifu' });
    expect(members.length).toBe(4);
  });
  it('卒業したメンバーは、指定したときだけ一覧に出る', async () => {
    const r = make();
    expect((await r.directory.listMembers({ groupId: 'g1' })).length).toBe(5);
    expect((await r.directory.listMembers({ groupId: 'g1', includeGraduated: true })).length).toBe(6);
  });
  it('最推しは1人だけ：新しく最推しにすると、前の最推しは「推し」になる', async () => {
    const r = make();
    await r.oshi.upsert('member', 'm201', 'main');
    const list = await r.oshi.list();
    expect(list.filter((o) => o.level === 'main' && o.targetType === 'member').map((o) => o.targetId)).toEqual(['m201']);
    expect(list.find((o) => o.targetId === 'm101')?.level).toBe('oshi');
  });
  it('推しの登録を外せる（戻り値なしの操作でエラーにならない）', async () => {
    const r = make();
    const e = await r.oshi.find('member', 'm101');
    await expect(r.oshi.remove(e!.id)).resolves.toBeUndefined();
    expect(await r.oshi.find('member', 'm101')).toBeUndefined();
  });
  it('参戦記録を消すと、つながっていたチェキは残り、つながりだけ外れる', async () => {
    const r = make();
    expect((await r.cheki.list({ recordId: 'r22' })).length).toBe(2);
    await r.activity.removeRecord('r22');
    expect(await r.activity.getRecord('r22')).toBeUndefined();
    expect((await r.cheki.get('c01'))?.recordId).toBeUndefined();
  });
  it('書いたものは保存され、作り直しても残る', async () => {
    const r1 = make();
    const e = await r1.activity.createExpense({ date: '2026-12-09', category: 'goods', title: 'タオル', amountYen: 2000, memo: '' });
    const r2 = make();
    expect((await r2.activity.getExpense(e.id))?.title).toBe('タオル');
  });
  it('「すべて消す」で記録が空になり、見た目の設定は残る', async () => {
    const r = make();
    const st = await r.user.getSettings();
    await r.user.saveSettings({ ...st, theme: { base: 'dark', accent: 'red' } });
    await r.user.reset('empty');
    expect(await r.activity.listRecords()).toEqual([]);
    expect(await r.cheki.list()).toEqual([]);
    expect((await r.user.getSettings()).theme.base).toBe('dark');
    await r.user.reset('sample');
    expect((await r.activity.listRecords()).length).toBeGreaterThan(10);
  });
  it('返したデータを書き換えても、保存されているデータは変わらない', async () => {
    const r = make();
    const rec = await r.activity.getRecord('r22');
    rec!.title = '書き換え';
    expect((await r.activity.getRecord('r22'))?.title).not.toBe('書き換え');
  });
  it('壊れた保存データは見本で上書きしない：元のデータを保管して、空で開き、知らせる', async () => {
    storage.setItem(STORAGE_KEY, '{broken');
    const r = make();
    expect(await r.activity.listRecords()).toEqual([]);
    const st = await r.user.getStorageStatus();
    expect(st.state).toBe('corrupt');
    expect(st.backupKey).toBeTruthy();
    expect(storage.getItem(st.backupKey!)).toBe('{broken');
    expect(await r.user.exportBackup()).toBe('{broken');
    // 閉じても保管した元のデータは残る
    await r.user.dismissStorageIssue();
    expect((await r.user.getStorageStatus()).state).toBe('ok');
    expect(storage.getItem(st.backupKey!)).toBe('{broken');
  });
  it('新しい版のアプリのデータは上書きしない', async () => {
    const raw = JSON.stringify({ schema: 99, records: [{ id: 'future' }] });
    storage.setItem(STORAGE_KEY, raw);
    const r = make();
    expect((await r.user.getStorageStatus()).state).toBe('newer');
    // 書き込みは成功したふりをせず、エラーを返す（画面に「保存しました」と出さない）
    await expect(r.activity.createExpense({ date: '2026-12-09', category: 'goods', title: 'x', amountYen: 1, memo: '' })).rejects.toBeInstanceOf(StorageReadOnlyError);
    await expect(r.cheki.create({ memberIds: [], takenOn: '2026-12-09', eventName: '', kind: 'solo', memo: '', tags: [] }, { full: 'data:image/png;base64,QQ' })).rejects.toBeInstanceOf(StorageReadOnlyError);
    expect(await r.user.isWritable()).toBe(false);
    expect(await images.keys()).toEqual([]);
    expect(storage.getItem(STORAGE_KEY)).toBe(raw);
  });
  it('古い版（v1）のデータを移す：画像は保管庫へ、1人を推した記録はその人の枚数に', async () => {
    const v1 = {
      schema: 1,
      oshi: [],
      chekis: [{ id: 'c9', image: 'data:image/png;base64,AAAA', memberIds: ['m101'], takenOn: '2026-01-01', eventName: '', kind: 'solo', memo: '', tags: [], createdAt: '' }],
      records: [
        { id: 'a', date: '2026-01-01', title: 'A', groupIds: ['g1'], memberIds: ['m101'], ticketYen: 0, chekiCount: 3, chekiYen: 0, goodsYen: 0, transportYen: 0, otherYen: 0, memo: '', createdAt: '' },
        { id: 'b', date: '2026-01-02', title: 'B', groupIds: ['g1'], memberIds: ['m101', 'm102'], ticketYen: 0, chekiCount: 4, chekiYen: 0, goodsYen: 0, transportYen: 0, otherYen: 0, memo: '', createdAt: '' },
      ],
      expenses: [],
      profile: { nickname: 'x', handle: '', bio: '', avatarColor: '#000' },
      settings: { theme: { base: 'dark', accent: 'red' }, textSize: 'standard', weekStart: 'sun', notifications: {}, defaultPrefectureId: 'all' },
      account: { status: 'guest', createdAt: '' },
      membership: { plan: 'free' },
    };
    storage.setItem(LEGACY_KEY_V1, JSON.stringify(v1));
    const r = make();
    const c = await r.cheki.get('c9');
    expect(c?.imageKey).toBe('img_c9');
    expect(await r.cheki.imageUrl('img_c9')).toBe('data:image/png;base64,AAAA');
    expect((await r.activity.getRecord('a'))?.chekiShots).toEqual([{ memberIds: ['m101'], count: 3 }]);
    expect((await r.activity.getRecord('b'))?.chekiShots).toEqual([]);
    expect((await r.user.getSettings()).theme.base).toBe('dark');
    expect((await r.user.getSettings()).regionId).toBe('tokai');
    // 画像を保管庫に入れ終えたら v1 は消える。新しい保存データに画像は入らない
    await r.ready;
    expect(await images.get('img_c9')).toBe('data:image/png;base64,AAAA');
    expect(storage.getItem(LEGACY_KEY_V1)).toBeNull();
    expect(storage.getItem(STORAGE_KEY)).not.toContain('base64');
  });
  it('チェキを追加すると、画像は保管庫に入り、記録にはキーだけが残る', async () => {
    const r = make();
    const c = await r.cheki.create({ memberIds: ['m101'], takenOn: '2026-12-09', eventName: '', kind: 'solo', memo: '', tags: [] }, { full: 'data:image/jpeg;base64,FULL', thumb: 'data:image/jpeg;base64,TH' });
    expect(c.imageKey).not.toContain('data:');
    expect(await r.cheki.imageUrl(c.imageKey)).toBe('data:image/jpeg;base64,FULL');
    expect(await r.cheki.imageUrl(c.thumbKey!)).toBe('data:image/jpeg;base64,TH');
    expect(storage.getItem(STORAGE_KEY)).not.toContain('base64');
    await r.cheki.remove(c.id);
    expect(await images.get(c.imageKey)).toBeUndefined();
  });
  it('名鑑：ページ分け・件数・五十音の行・ID でまとめて引く', async () => {
    const r = make();
    const all = await r.directory.listMembers();
    const p1 = await r.directory.listMembers({ limit: 10 });
    const p2 = await r.directory.listMembers({ limit: 10, offset: 10 });
    expect(p1).toHaveLength(10);
    expect(p2[0]?.id).toBe(all[10]?.id);
    expect(await r.directory.count('members')).toBe(all.length);
    const ka = await r.directory.listGroups({ kanaRow: 'か' });
    expect(ka.every((g) => ['か', 'が', 'き', 'ぎ', 'く', 'ぐ', 'け', 'げ', 'こ', 'ご'].includes(g.kana[0]!))).toBe(true);
    const b = await r.directory.getMany({ memberIds: ['m101', 'nope'], groupIds: ['g2'] });
    expect(b.members.map((m) => m.id)).toEqual(['m101']);
    expect(b.groups.map((g) => g.id)).toEqual(['g2']);
    expect((await r.directory.memberCounts(['g1']))['g1']).toBe(5);
    expect((await r.directory.listGroups({ agencyId: 'a1' })).map((g) => g.id).sort()).toEqual(['g1', 'g4']);
    expect(await r.directory.count('groups', { agencyId: 'a1' })).toBe(2);
    const soon = await r.directory.listMembers({ birthdayWithin: { from: '2026-12-09', days: 31 } });
    expect(soon.length).toBeGreaterThan(0);
    expect(soon.length).toBeLessThan(all.length);
    expect(soon.every((m) => m.birthday && (m.birthday.month === 12 ? m.birthday.day >= 9 : m.birthday.month === 1 && m.birthday.day <= 9))).toBe(true);
  });
  it('名鑑：地方で絞る（東海の外の地方は0件）', async () => {
    const r = make();
    expect((await r.directory.listGroups({ regionId: 'tokai' })).length).toBe(8);
    expect(await r.directory.listGroups({ regionId: 'kanto' })).toEqual([]);
  });
  it('最推しはメンバー1人・グループ1組まで', async () => {
    const r = make();
    await r.oshi.upsert('group', 'g2', 'main');
    await r.oshi.upsert('group', 'g1', 'main');
    const list = await r.oshi.list();
    expect(list.filter((o) => o.level === 'main' && o.targetType === 'group').map((o) => o.targetId)).toEqual(['g1']);
    expect(list.filter((o) => o.level === 'main' && o.targetType === 'member').map((o) => o.targetId)).toEqual(['m101']);
  });
  it('書き出し（JSON）に記録が入る', async () => {
    const r = make();
    const json = JSON.parse(await r.user.exportAll()) as { app: string; records: unknown[] };
    expect(json.app).toBe('oshilog97');
    expect(json.records.length).toBeGreaterThan(10);
  });

  /* ---------- ふつうでない場合 ---------- */
  const v1Data = () => ({
    schema: 1,
    oshi: [],
    chekis: [
      { id: 'c1', image: 'data:image/png;base64,AAAA', memberIds: [], takenOn: '2026-01-01', eventName: '', kind: 'solo', memo: '', tags: [], createdAt: '' },
      { id: 'c2', image: 'data:image/png;base64,BBBB', memberIds: [], takenOn: '2026-01-02', eventName: '', kind: 'solo', memo: '', tags: [], createdAt: '' },
    ],
    records: [],
    expenses: [],
    profile: { nickname: 'x', handle: '', bio: '', avatarColor: '#000' },
    settings: { theme: { base: 'light', accent: 'red' }, textSize: 'standard', weekStart: 'sun', notifications: {}, defaultPrefectureId: 'all' },
    account: { status: 'guest', createdAt: '' },
    membership: { plan: 'free' },
  });
  it('移し替えの途中で閉じても、次に開いたとき続きから移し、画像が残る', async () => {
    storage.setItem(LEGACY_KEY_V1, JSON.stringify(v1Data()));
    // 1回目：画像の保管庫が書けない（途中で閉じたのと同じ）
    const broken: ImageStore = { ...images, put: async () => Promise.reject(new Error('閉じた')) };
    const r1 = createMockRepositories({ storage, images: broken });
    await r1.ready;
    expect(storage.getItem(LEGACY_KEY_V1)).toBeTruthy(); // v1 は残る
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!).pendingMigration.keys).toEqual(['img_c1', 'img_c2']);
    // 2回目：ふつうに開く → 続きから移す
    const r2 = make();
    await r2.ready;
    expect(await images.get('img_c1')).toBe('data:image/png;base64,AAAA');
    expect(await images.get('img_c2')).toBe('data:image/png;base64,BBBB');
    expect(storage.getItem(LEGACY_KEY_V1)).toBeNull();
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!).pendingMigration).toBeUndefined();
    expect(await r2.cheki.imageUrl('img_c2')).toBe('data:image/png;base64,BBBB');
  });
  it('移し替えの途中で1枚だけ入っていた：残りだけ入れる', async () => {
    storage.setItem(LEGACY_KEY_V1, JSON.stringify(v1Data()));
    let n = 0;
    const flaky: ImageStore = { ...images, put: async (k, v) => (n++ === 0 ? images.put(k, v) : Promise.reject(new Error('閉じた'))) };
    await createMockRepositories({ storage, images: flaky }).ready;
    expect(await images.keys()).toEqual(['img_c1']);
    const r = make();
    await r.ready;
    expect((await images.keys()).sort()).toEqual(['img_c1', 'img_c2']);
    expect(storage.getItem(LEGACY_KEY_V1)).toBeNull();
  });
  it('すべて消す・見本に戻すと、チェキの画像も保管庫から消える', async () => {
    const r = make();
    await r.cheki.create({ memberIds: [], takenOn: '2026-12-09', eventName: '', kind: 'solo', memo: '', tags: [] }, { full: 'data:image/png;base64,QQ', thumb: 'data:image/png;base64,TT' });
    expect((await images.keys()).length).toBe(2);
    await r.user.reset('empty');
    expect(await images.keys()).toEqual([]);
    expect(await r.cheki.list()).toEqual([]);
    await r.cheki.create({ memberIds: [], takenOn: '2026-12-09', eventName: '', kind: 'solo', memo: '', tags: [] }, { full: 'data:image/png;base64,QQ' });
    await r.user.reset('sample');
    expect(await images.keys()).toEqual([]);
  });
  it('チェキの追加：小さい画像の保存に失敗したら、元の画像も消して記録を作らない', async () => {
    const r = make();
    const before = (await r.cheki.list()).length;
    const failThumb: ImageStore = { ...images, put: async (k, v) => (k.startsWith('thumb_') ? Promise.reject(new Error('容量')) : images.put(k, v)) };
    const r2 = createMockRepositories({ storage, images: failThumb });
    await expect(r2.cheki.create({ memberIds: [], takenOn: '2026-12-09', eventName: '', kind: 'solo', memo: '', tags: [] }, { full: 'data:image/png;base64,QQ', thumb: 'data:image/png;base64,TT' })).rejects.toThrow();
    expect(await images.keys()).toEqual([]);
    expect((await r2.cheki.list()).length).toBe(before);
  });
  it('チェキの追加：記録の保存が容量で失敗したら、入れた画像を消す', async () => {
    const r = make();
    const full = new MemoryStorage();
    full.map = new Map(storage.map);
    full.setItem = () => {
      const e = new Error('quota');
      e.name = 'QuotaExceededError';
      throw e;
    };
    const r2 = createMockRepositories({ storage: full, images });
    await expect(r2.cheki.create({ memberIds: [], takenOn: '2026-12-09', eventName: '', kind: 'solo', memo: '', tags: [] }, { full: 'data:image/png;base64,QQ' })).rejects.toBeInstanceOf(StorageFullError);
    expect(await images.keys()).toEqual([]);
    expect(r).toBeTruthy();
  });
  it('開いたとき、どのチェキにも使われていない画像を片付ける', async () => {
    const r = make();
    const c = await r.cheki.create({ memberIds: [], takenOn: '2026-12-09', eventName: '', kind: 'solo', memo: '', tags: [] }, { full: 'data:image/png;base64,QQ' });
    await images.put('img_orphan', 'data:image/png;base64,ZZ');
    const r2 = make();
    await r2.ready;
    expect(await images.keys()).toEqual([c.imageKey]);
  });
  it('チェキを記録につなぐとき、選んだ分だけ記録のチェキ代を直す。外すと recordId が消える', async () => {
    const r = make();
    const rec = await r.activity.createRecord({ date: '2026-12-09', title: 'A', groupIds: [], memberIds: [], ticketYen: 0, chekiCount: 1, chekiShots: [], chekiYen: 1000, goodsYen: 0, transportYen: 0, otherYen: 0, memo: '' });
    const c = await r.cheki.create({ memberIds: [], takenOn: '2026-12-09', eventName: '', kind: 'solo', memo: '', tags: [], priceYen: 1500, recordId: rec.id }, { full: 'data:image/png;base64,QQ' }, { adjustRecordYen: [{ recordId: rec.id, deltaYen: 1500 }] });
    expect((await r.activity.getRecord(rec.id))?.chekiYen).toBe(2500);
    await r.cheki.update(c.id, { recordId: undefined }, { adjustRecordYen: [{ recordId: rec.id, deltaYen: -1500 }] });
    expect((await r.activity.getRecord(rec.id))?.chekiYen).toBe(1000);
    expect((await r.cheki.get(c.id))?.recordId).toBeUndefined();
  });
  it('アルバムのページ分け・枚数・絞り込みの候補', async () => {
    const r = make();
    const all = await r.cheki.list();
    const p1 = await r.cheki.list({ limit: 2 });
    const p2 = await r.cheki.list({ limit: 2, offset: 2 });
    expect(p1.map((c) => c.id)).toEqual(all.slice(0, 2).map((c) => c.id));
    expect(p2.map((c) => c.id)).toEqual(all.slice(2, 4).map((c) => c.id));
    expect(await r.cheki.count()).toBe(all.length);
    const f = await r.cheki.facets();
    expect(f.total).toBe(all.length);
    expect(f.months.reduce((a, m) => a + m.count, 0)).toBe(all.length);
    expect(f.noMember).toBe(all.filter((c) => !c.memberIds.length).length);
  });
  it('ニュースと特集は地方で絞れる（グループに関係しないものはどこでも出る）', async () => {
    const r = make();
    const all = await r.content.listNews();
    const tokai = await r.content.listNews({ regionId: 'tokai' });
    expect(tokai.length).toBeGreaterThan(0);
    expect(tokai.length).toBeLessThanOrEqual(all.length);
    const other = await r.content.listNews({ regionId: 'kanto' });
    expect(other.every((n) => !n.groupIds.length && !n.memberIds.length)).toBe(true);
    expect((await r.content.listFeatures({ regionId: 'tokai' })).length).toBeGreaterThan(0);
  });
  it('誕生日の月で引ける', async () => {
    const r = make();
    const ms = await r.directory.listMembers({ birthdayMonth: 4 });
    expect(ms.length).toBeGreaterThan(0);
    expect(ms.every((m) => m.birthday?.month === 4)).toBe(true);
  });
});
