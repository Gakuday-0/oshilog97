import { beforeEach, describe, expect, it } from 'vitest';
import { createMockRepositories, STORAGE_KEY, type KeyValueStorage } from '../../src/data/mock/mockRepositories';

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
beforeEach(() => {
  storage = new MemoryStorage();
});

describe('仮データのリポジトリ', () => {
  it('はじめて開くと見本のデータが入り、保存される', async () => {
    const r = createMockRepositories({ storage });
    expect((await r.activity.listRecords()).length).toBeGreaterThan(10);
    expect(storage.getItem(STORAGE_KEY)).toBeTruthy();
  });
  it('名鑑の検索：カタカナで探しても、ひらがなの読みに当たる', async () => {
    const r = createMockRepositories({ storage });
    const groups = await r.directory.listGroups({ q: 'ネオン' });
    expect(groups.map((g) => g.id)).toEqual(['g3']);
  });
  it('名鑑の地域：岐阜だけ', async () => {
    const r = createMockRepositories({ storage });
    const groups = await r.directory.listGroups({ prefectureId: 'gifu' });
    expect(groups.every((g) => g.prefectureId === 'gifu')).toBe(true);
    const members = await r.directory.listMembers({ prefectureId: 'gifu' });
    expect(members.length).toBe(4);
  });
  it('卒業したメンバーは、指定したときだけ一覧に出る', async () => {
    const r = createMockRepositories({ storage });
    expect((await r.directory.listMembers({ groupId: 'g1' })).length).toBe(5);
    expect((await r.directory.listMembers({ groupId: 'g1', includeGraduated: true })).length).toBe(6);
  });
  it('最推しは1人だけ：新しく最推しにすると、前の最推しは「推し」になる', async () => {
    const r = createMockRepositories({ storage });
    await r.oshi.upsert('member', 'm201', 'main');
    const list = await r.oshi.list();
    expect(list.filter((o) => o.level === 'main' && o.targetType === 'member').map((o) => o.targetId)).toEqual(['m201']);
    expect(list.find((o) => o.targetId === 'm101')?.level).toBe('oshi');
  });
  it('推しの登録を外せる（戻り値なしの操作でエラーにならない）', async () => {
    const r = createMockRepositories({ storage });
    const e = await r.oshi.find('member', 'm101');
    await expect(r.oshi.remove(e!.id)).resolves.toBeUndefined();
    expect(await r.oshi.find('member', 'm101')).toBeUndefined();
  });
  it('参戦記録を消すと、つながっていたチェキは残り、つながりだけ外れる', async () => {
    const r = createMockRepositories({ storage });
    expect((await r.cheki.list({ recordId: 'r22' })).length).toBe(2);
    await r.activity.removeRecord('r22');
    expect(await r.activity.getRecord('r22')).toBeUndefined();
    expect((await r.cheki.get('c01'))?.recordId).toBeUndefined();
  });
  it('書いたものは保存され、作り直しても残る', async () => {
    const r1 = createMockRepositories({ storage });
    const e = await r1.activity.createExpense({ date: '2026-12-09', category: 'goods', title: 'タオル', amountYen: 2000, memo: '' });
    const r2 = createMockRepositories({ storage });
    expect((await r2.activity.getExpense(e.id))?.title).toBe('タオル');
  });
  it('「すべて消す」で記録が空になり、見た目の設定は残る', async () => {
    const r = createMockRepositories({ storage });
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
    const r = createMockRepositories({ storage });
    const rec = await r.activity.getRecord('r22');
    rec!.title = '書き換え';
    expect((await r.activity.getRecord('r22'))?.title).not.toBe('書き換え');
  });
  it('壊れた保存データは見本に戻して開く', async () => {
    storage.setItem(STORAGE_KEY, '{broken');
    const r = createMockRepositories({ storage });
    expect((await r.activity.listRecords()).length).toBeGreaterThan(10);
  });
  it('書き出し（JSON）に記録が入る', async () => {
    const r = createMockRepositories({ storage });
    const json = JSON.parse(await r.user.exportAll()) as { app: string; records: unknown[] };
    expect(json.app).toBe('oshilog97');
    expect(json.records.length).toBeGreaterThan(10);
  });
});
