import { describe, expect, it } from 'vitest';
import { monthlySeries, recordTotalYen, summarize, toExpenseLines, upcomingBirthdays, yearRange } from '../../src/domain/aggregate';
import { monthMatrix, daysUntilBirthday } from '../../src/domain/date';
import { kanaRow, normalizeForSearch } from '../../src/domain/format';
import type { AttendanceRecord, Expense, Member } from '../../src/domain/types';
import { SAMPLE_EXPENSES, SAMPLE_RECORDS } from '../../src/data/mock/seedUser';

const rec = (p: Partial<AttendanceRecord>): AttendanceRecord => ({
  id: 'r', date: '2026-01-10', title: 't', groupIds: [], memberIds: [], ticketYen: 0, chekiCount: 0, chekiYen: 0, goodsYen: 0, transportYen: 0, otherYen: 0, memo: '', createdAt: '', ...p,
});
const exp = (p: Partial<Expense>): Expense => ({ id: 'e', date: '2026-01-10', category: 'online', title: 't', amountYen: 0, memo: '', createdAt: '', ...p });

describe('集計', () => {
  it('参戦記録の金額は5つの分類の合計', () => {
    expect(recordTotalYen(rec({ ticketYen: 3000, chekiYen: 4500, goodsYen: 2000, transportYen: 840, otherYen: 600 }))).toBe(10940);
  });
  it('期間の集計：回数・チェキ枚数・分類ごとの金額・合計', () => {
    const rs = [rec({ id: 'a', date: '2026-01-05', ticketYen: 2500, chekiCount: 3, chekiYen: 4500, groupIds: ['g1'], memberIds: ['m1'] }), rec({ id: 'b', date: '2026-02-01', ticketYen: 9999 })];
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
  });
  it('月ごとの合計を足すと、その年の合計と同じ（見本データ）', () => {
    const series = monthlySeries(SAMPLE_RECORDS, SAMPLE_EXPENSES, 2026);
    const [from, to] = yearRange(2026);
    const year = summarize(SAMPLE_RECORDS, SAMPLE_EXPENSES, from, to);
    expect(series.reduce((a, m) => a + m.totalYen, 0)).toBe(year.totalYen);
    expect(series.reduce((a, m) => a + m.attendanceCount, 0)).toBe(year.attendanceCount);
    expect(series).toHaveLength(12);
  });
  it('支出の行：0円の分類は行にしない・新しい順', () => {
    const lines = toExpenseLines([rec({ id: 'a', date: '2026-01-05', ticketYen: 2500 })], [exp({ id: 'x', date: '2026-01-20', amountYen: 100 })]);
    expect(lines.map((l) => l.key)).toEqual(['x', 'a:ticket']);
  });
});

describe('誕生日', () => {
  const m = (id: string, month: number, day: number, status: Member['status'] = 'active'): Member => ({
    id, groupId: 'g', name: id, kana: id, birthday: { month, day }, color: { name: '赤', hex: '#f00' }, status, profile: '', links: [],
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
