import { describe, expect, it } from 'vitest';
import { chekiIncludedYen, planChekiMoney, recordChekiRoom, memberChekiCounts, monthlySeries, normalizeShots, overlapsRecord, recordTotalYen, summarize, toExpenseLines, unassignedChekiCount, upcomingBirthdays, yearRange } from '../../src/domain/aggregate';
import { groupOn, groupsOn, isCurrentMemberOf, memberGroupIds, nameOn, wasMemberOf } from '../../src/domain/member';
import { monthMatrix, daysUntilBirthday } from '../../src/domain/date';
import { kanaRow, normalizeForSearch } from '../../src/domain/format';
import type { AttendanceRecord, Cheki, Expense, Member } from '../../src/domain/types';
import { SAMPLE_CHEKIS, SAMPLE_EXPENSES, SAMPLE_RECORDS } from '../../src/data/mock/seedUser';

const rec = (p: Partial<AttendanceRecord>): AttendanceRecord => ({
  id: 'r', date: '2026-01-10', title: 't', groupIds: [], memberIds: [], ticketYen: 0, chekiCount: 0, chekiShots: [], chekiYen: 0, goodsYen: 0, transportYen: 0, otherYen: 0, memo: '', createdAt: '', ...p,
});
const exp = (p: Partial<Expense>): Expense => ({ id: 'e', date: '2026-01-10', category: 'online', title: 't', amountYen: 0, memo: '', createdAt: '', ...p });
const ck = (p: Partial<Cheki>): Cheki => ({ id: 'c', imageKey: 'img_c', memberIds: [], takenOn: '2026-01-10', eventName: '', kind: 'solo', memo: '', tags: [], createdAt: '', ...p });

describe('集計', () => {
  it('参戦記録の金額は5つの分類の合計', () => {
    expect(recordTotalYen(rec({ ticketYen: 3000, chekiYen: 4500, goodsYen: 2000, transportYen: 840, otherYen: 600 }))).toBe(10940);
  });
  it('期間の集計：回数・チェキ枚数・分類ごとの金額・合計', () => {
    const rs = [rec({ id: 'a', date: '2026-01-05', ticketYen: 2500, chekiCount: 3, chekiShots: [{ memberIds: ['m1'], count: 3 }], chekiYen: 4500, groupIds: ['g1'], memberIds: ['m1'] }), rec({ id: 'b', date: '2026-02-01', ticketYen: 9999 })];
    const es = [exp({ id: 'x', date: '2026-01-20', category: 'gift', amountYen: 3000 })];
    const s = summarize(rs, es, '2026-01-01', '2026-01-31');
    expect(s.attendanceCount).toBe(1);
    expect(s.chekiCount).toBe(3);
    expect(s.byCategory.ticket).toBe(2500);
    expect(s.byCategory.cheki).toBe(4500);
    expect(s.byCategory.gift).toBe(3000);
    expect(s.totalYen).toBe(10000);
    expect(s.attendanceByGroup).toEqual([{ groupId: 'g1', count: 1 }]);
    expect(s.chekiByMember).toEqual([{ memberId: 'm1', count: 3 }]);
    expect(s.chekiUnassigned).toBe(0);
  });
  it('2人を推した日：メンバー別の枚数どおりに数え、先頭の人にまとめない', () => {
    const r = rec({ chekiCount: 5, memberIds: ['m1', 'm2'], chekiShots: [{ memberIds: ['m1'], count: 3 }, { memberIds: ['m2'], count: 2 }] });
    const s = summarize([r], [], '2026-01-01', '2026-01-31');
    expect(s.chekiByMember).toEqual([{ memberId: 'm1', count: 3 }, { memberId: 'm2', count: 2 }]);
  });
  it('メンバー別の枚数が合計より少ない分は「メンバー未設定」', () => {
    const r = rec({ chekiCount: 5, memberIds: ['m1', 'm2'], chekiShots: [{ memberIds: ['m1'], count: 2 }] });
    const s = summarize([r], [], '2026-01-01', '2026-01-31');
    expect(s.chekiCount).toBe(5);
    expect(s.chekiByMember).toEqual([{ memberId: 'm1', count: 2 }]);
    expect(s.chekiUnassigned).toBe(3);
  });
  it('チェキの画像：記録につないだものは金額を足さない。つながっていないものは枚数と金額に入る', () => {
    const r = rec({ id: 'a', chekiCount: 2, chekiYen: 3000, chekiShots: [{ memberIds: ['m1'], count: 2 }] });
    const linked = ck({ id: 'c1', recordId: 'a', memberIds: ['m1'], priceYen: 1500 });
    const loose = ck({ id: 'c2', memberIds: ['m2'], priceYen: 1000, eventName: 'オンライン' });
    const s = summarize([r], [], '2026-01-01', '2026-01-31', [linked, loose]);
    expect(s.byCategory.cheki).toBe(4000); // 記録の 3000 ＋ つながっていない 1000（つないだ 1500 は足さない）
    expect(s.chekiCount).toBe(3);
    expect(s.albumCount).toBe(2);
    expect(s.chekiByMember).toEqual([{ memberId: 'm1', count: 2 }, { memberId: 'm2', count: 1 }]);
  });
  it('記録につないだ画像が記録の枚数より多ければ、画像の数を撮った枚数にする', () => {
    const r = rec({ id: 'a', chekiCount: 1, chekiShots: [{ memberIds: ['m1'], count: 1 }] });
    const s = summarize([r], [], '2026-01-01', '2026-01-31', [ck({ id: 'c1', recordId: 'a' }), ck({ id: 'c2', recordId: 'a' })]);
    expect(s.chekiCount).toBe(2);
    expect(s.chekiUnassigned).toBe(1);
  });
  it('2人が写った1枚は、実物は1枚。メンバーごとの延べにはそれぞれ1枚', () => {
    const r = rec({ chekiCount: 4, memberIds: ['m1', 'm2'], chekiShots: [{ memberIds: ['m1'], count: 2 }, { memberIds: ['m1', 'm2'], count: 1 }] });
    const s = summarize([r], [], '2026-01-01', '2026-01-31');
    expect(s.chekiCount).toBe(4); // 実物
    expect(s.chekiByMember).toEqual([{ memberId: 'm1', count: 3 }, { memberId: 'm2', count: 1 }]); // 延べ
    expect(s.chekiUnassigned).toBe(1); // 4 − 内訳の実物 3
    expect(unassignedChekiCount(r)).toBe(1);
    expect(memberChekiCounts(r).get('m2')).toBe(1);
  });
  it('内訳を整える：同じ顔ぶれはまとめ、0枚・空の行は除く', () => {
    expect(normalizeShots([{ memberIds: ['b', 'a'], count: 1 }, { memberIds: ['a', 'b'], count: 2 }, { memberIds: [], count: 3 }, { memberIds: ['c'], count: 0 }])).toEqual([{ memberIds: ['a', 'b'], count: 3 }]);
  });
  it('チェキをつなぐ・外すときの金額の影響', () => {
    const a = rec({ id: 'a' });
    const b = rec({ id: 'b' });
    // つなぐ：記録のチェキ代0円 → 足すのが既定
    const p1 = planChekiMoney({ priceYen: 1500, recordId: 'a', records: [a, b], chekis: [] });
    expect(p1.link).toMatchObject({ price: 1500, room: 0, add: true });
    expect(p1.adjust).toEqual([{ recordId: 'a', deltaYen: 1500 }]);
    expect(p1.includedYen).toBe(1500);
    // 0円のチェキは何もしない
    expect(planChekiMoney({ priceYen: 0, recordId: 'a', records: [a], chekis: [] })).toMatchObject({ adjust: [], includedYen: 0 });
    // つないでいない
    expect(planChekiMoney({ priceYen: 1500, recordId: undefined, records: [a], chekis: [] })).toMatchObject({ adjust: [], includedYen: undefined, extraYen: 1500 });
  });
  it('同じ記録に2枚続けてつないでも、2枚目の金額が消えない（N23）', () => {
    // 記録のチェキ代0円 → 1枚目で1,500円足す → 2枚目も「入っていない」ので足すのが既定
    const a1 = rec({ id: 'a', chekiYen: 1500 });
    const first = ck({ id: 'c1', recordId: 'a', priceYen: 1500, includedYen: 1500 });
    const p2 = planChekiMoney({ priceYen: 1500, recordId: 'a', records: [a1], chekis: [first] });
    expect(p2.link).toMatchObject({ room: 0, add: true });
    expect(p2.adjust).toEqual([{ recordId: 'a', deltaYen: 1500 }]);
    // 記録に先に3,000円入れていたら、2枚とも「もう入っている」
    const a2 = rec({ id: 'a', chekiYen: 3000 });
    const q2 = planChekiMoney({ priceYen: 1500, recordId: 'a', records: [a2], chekis: [first] });
    expect(q2.link).toMatchObject({ room: 1500, add: false });
    expect(q2.adjust).toEqual([]);
    expect(q2.includedYen).toBe(1500);
    // 足さないを選んでも、入りきらない分は別に数える（集計から消えない）
    const k = planChekiMoney({ priceYen: 1500, recordId: 'a', records: [a1], chekis: [first], choices: { link: 'keep' } });
    expect(k).toMatchObject({ includedYen: 0, extraYen: 1500, adjust: [] });
  });
  it('外すときは、このチェキの分として記録に入れた額だけ引く（N24）', () => {
    const a = rec({ id: 'a', chekiYen: 5000 });
    // 記録に入れていない（includedYen 0）チェキを外しても、関係のないチェキ代は引かない
    const notIn = ck({ id: 'c', recordId: 'a', priceYen: 1500, includedYen: 0 });
    const n = planChekiMoney({ before: notIn, priceYen: 1500, recordId: undefined, records: [a], chekis: [notIn] });
    expect(n.adjust).toEqual([]);
    expect(n.unlink).toBeUndefined();
    const half = ck({ id: 'c', recordId: 'a', priceYen: 1500, includedYen: 700 });
    const p = planChekiMoney({ before: half, priceYen: 1500, recordId: undefined, records: [a], chekis: [half] });
    expect(p.unlink).toMatchObject({ amount: 700, subtract: true });
    expect(p.adjust).toEqual([{ recordId: 'a', deltaYen: -700 }]);
    // 別の記録へつなぎ直す：前から引いて、先に足す
    const b = rec({ id: 'b', chekiYen: 0 });
    const m = planChekiMoney({ before: half, priceYen: 1500, recordId: 'b', records: [a, b], chekis: [half] });
    expect(m.adjust).toEqual([{ recordId: 'a', deltaYen: -700 }, { recordId: 'b', deltaYen: 1500 }]);
  });
  it('つないだまま金額を変えたら、記録のチェキ代も同じだけ直すのが既定（N33）', () => {
    const a = rec({ id: 'a', chekiYen: 1500 });
    const c = ck({ id: 'c', recordId: 'a', priceYen: 1500, includedYen: 1500 });
    const up = planChekiMoney({ before: c, priceYen: 2000, recordId: 'a', records: [a], chekis: [c] });
    expect(up.sync).toMatchObject({ before: 1500, after: 2000, delta: 500, apply: true });
    expect(up.adjust).toEqual([{ recordId: 'a', deltaYen: 500 }]);
    const keep = planChekiMoney({ before: c, priceYen: 2000, recordId: 'a', records: [a], chekis: [c], choices: { sync: 'keep' } });
    expect(keep).toMatchObject({ adjust: [], includedYen: 1500, extraYen: 500 });
    // 金額もつなぎ先も同じなら、何もしない
    expect(planChekiMoney({ before: c, priceYen: 1500, recordId: 'a', records: [a], chekis: [c] })).toMatchObject({ adjust: [], includedYen: 'unchanged' });
  });
  it('前の版のデータ（includedYen なし）は、金額がまるごと記録に入っているとみなす（集計は変わらない）', () => {
    const old = ck({ id: 'c', recordId: 'a', priceYen: 1500 });
    expect(chekiIncludedYen(old)).toBe(1500);
    expect(chekiIncludedYen({ priceYen: 1500 })).toBe(0);
    expect(recordChekiRoom(rec({ id: 'a', chekiYen: 2000 }), [old])).toBe(500);
    const s = summarize([rec({ id: 'a', chekiYen: 2000 })], [], '2026-01-01', '2026-12-31', [old]);
    expect(s.totalYen).toBe(2000);
    // 記録に入っていない分は、集計に足す
    const s2 = summarize([rec({ id: 'a', chekiYen: 2000 })], [], '2026-01-01', '2026-12-31', [{ ...old, includedYen: 500 }]);
    expect(s2.totalYen).toBe(3000);
  });
  it('同じ日の記録と重なりそうな支出を見つける', () => {
    const rs = [rec({ id: 'a', date: '2026-01-05', chekiYen: 3000 })];
    expect(overlapsRecord(rs, '2026-01-05', 'cheki')?.id).toBe('a');
    expect(overlapsRecord(rs, '2026-01-05', 'online')).toBeUndefined();
    expect(overlapsRecord(rs, '2026-01-06', 'cheki')).toBeUndefined();
  });
  it('月ごとの合計を足すと、その年の合計と同じ（見本データ）', () => {
    const series = monthlySeries(SAMPLE_RECORDS, SAMPLE_EXPENSES, 2026, SAMPLE_CHEKIS);
    const [from, to] = yearRange(2026);
    const year = summarize(SAMPLE_RECORDS, SAMPLE_EXPENSES, from, to, SAMPLE_CHEKIS);
    expect(series.reduce((a, m) => a + m.totalYen, 0)).toBe(year.totalYen);
    expect(series.reduce((a, m) => a + m.attendanceCount, 0)).toBe(year.attendanceCount);
    expect(series.reduce((a, m) => a + m.chekiCount, 0)).toBe(year.chekiCount);
    expect(series).toHaveLength(12);
  });
  it('支出の行：0円の分類は行にしない・新しい順', () => {
    const lines = toExpenseLines([rec({ id: 'a', date: '2026-01-05', ticketYen: 2500 })], [exp({ id: 'x', date: '2026-01-20', amountYen: 100 })]);
    expect(lines.map((l) => l.key)).toEqual(['x', 'a:ticket']);
  });
});

describe('誕生日', () => {
  const m = (id: string, month: number, day: number, status: Member['status'] = 'active'): Member => ({
    id, groupId: 'g', affiliations: [{ groupId: 'g', role: 'member' }], name: id, kana: id, birthday: { month, day }, color: { name: '赤', hex: '#f00' }, status, profile: '', links: [],
  });
  it('年をまたぐ：12月から見た1月の誕生日', () => {
    expect(daysUntilBirthday('2026-12-30', 1, 2)).toBe(3);
    expect(daysUntilBirthday('2026-12-09', 12, 9)).toBe(0);
  });
  it('近い順・卒業したメンバーは除く', () => {
    const list = upcomingBirthdays([m('a', 12, 20), m('b', 12, 10), m('c', 12, 11, 'graduated'), m('d', 3, 1)], '2026-12-09', 31);
    expect(list.map((x) => x.member.id)).toEqual(['b', 'a']);
  });
});

describe('所属の履歴', () => {
  const m: Member = {
    id: 'x', groupId: 'g2', name: 'x', kana: 'x', color: { name: '赤', hex: '#f00' }, status: 'active', profile: '', links: [],
    affiliations: [
      { groupId: 'g1', role: 'member', from: '2023-01-01', to: '2024-12-31', endReason: 'transferred' },
      { groupId: 'g2', role: 'member', from: '2025-01-01' },
      { groupId: 'g3', role: 'concurrent', from: '2025-06-01' },
    ],
  };
  it('移籍した人：前のグループは「所属したことがある」、いまは新しいグループと兼任先', () => {
    expect(isCurrentMemberOf(m, 'g1')).toBe(false);
    expect(wasMemberOf(m, 'g1')).toBe(true);
    expect(isCurrentMemberOf(m, 'g2')).toBe(true);
    expect(isCurrentMemberOf(m, 'g3')).toBe(true);
    expect(memberGroupIds(m)).toEqual(['g2', 'g3', 'g1']);
  });
  it('記録の日付から当時のグループを引く', () => {
    expect(groupOn(m, '2024-06-01')).toBe('g1');
    expect(groupOn(m, '2025-03-01')).toBe('g2');
  });
  it('兼任の日は所属を全部返し、正規の所属を先に。記録の出演グループがあればそちらを選ぶ', () => {
    expect(groupsOn(m, '2025-07-01')).toEqual(['g2', 'g3']);
    expect(groupOn(m, '2025-07-01')).toBe('g2');
    expect(groupOn(m, '2025-07-01', ['g3'])).toBe('g3');
    expect(groupsOn(m, '2024-06-01')).toEqual(['g1']);
  });
  it('改名の前の日は、前の活動名', () => {
    const r: Member = { ...m, name: '新しい名', formerNames: [{ name: '前の名', kana: 'まえのな', until: '2025-03-31' }, { name: 'もっと前', kana: 'もっとまえ', until: '2024-03-31' }] };
    expect(nameOn(r, '2024-01-01')).toBe('もっと前');
    expect(nameOn(r, '2025-03-31')).toBe('前の名');
    expect(nameOn(r, '2025-04-01')).toBe('新しい名');
  });
});

describe('日付と文字', () => {
  it('カレンダー：2026年12月は火曜はじまり（日曜はじまりで2つ空く）', () => {
    const w = monthMatrix(2026, 12, 'sun');
    expect(w[0]!.slice(0, 3)).toEqual([null, null, '2026-12-01']);
    const wm = monthMatrix(2026, 12, 'mon');
    expect(wm[0]![1]).toBe('2026-12-01');
  });
  it('五十音の行（濁音・カタカナ・英字）', () => {
    expect(kanaRow('げつようび')).toBe('か');
    expect(kanaRow('ネオン')).toBe('な');
    expect(kanaRow('KAREN')).toBe('A–Z');
  });
  it('検索の正規化：カタカナ・全角英字・空白を揃える', () => {
    expect(normalizeForSearch('ネオン ランタン')).toBe(normalizeForSearch('ねおんらんたん'));
    expect(normalizeForSearch('ＭＩＯ')).toBe('mio');
  });
});

describe('チェキに写った人の当時の所属', () => {
  const m = (p: Partial<Member>): Member => ({ id: 'm', name: 'A', groupId: 'g2', color: { name: '', hex: '#000' }, affiliations: [], ...p }) as Member;
  it('兼任の人は、チェキに覚えた所属を使う。覚えていなければチェキのグループを先に', async () => {
    const { chekiMemberGroup } = await import('../../src/domain/member');
    const both = m({ affiliations: [{ groupId: 'g1', role: 'member', from: '2026-01-01' }, { groupId: 'g2', role: 'concurrent', from: '2026-01-01' }] as Member['affiliations'] });
    expect(chekiMemberGroup(both, { takenOn: '2026-05-01', memberGroups: { m: 'g2' } })).toBe('g2');
    expect(chekiMemberGroup(both, { takenOn: '2026-05-01', groupId: 'g2' })).toBe('g2');
    expect(chekiMemberGroup(both, { takenOn: '2026-05-01' })).toBe('g1');
  });
  it('撮った日の所属がわからないときは、いまのグループを出さない', async () => {
    const { chekiMemberGroup } = await import('../../src/domain/member');
    const later = m({ affiliations: [{ groupId: 'g2', role: 'member', from: '2026-06-01' }] as Member['affiliations'] });
    expect(chekiMemberGroup(later, { takenOn: '2026-05-01' })).toBe('');
  });
});
