import type { AttendanceRecord, Expense, ExpenseCategory, ID, ISODate, Member } from './types';
import { daysUntilBirthday } from './date';

/** 支出の分類の表示名（並び順もこの順） */
export const EXPENSE_CATEGORIES: readonly { id: ExpenseCategory; label: string }[] = [
  { id: 'ticket', label: 'チケット' },
  { id: 'cheki', label: 'チェキ' },
  { id: 'goods', label: '物販' },
  { id: 'transport', label: '交通' },
  { id: 'online', label: '通販・配信' },
  { id: 'gift', label: 'プレゼント・企画' },
  { id: 'other', label: 'その他' },
];
export function categoryLabel(id: ExpenseCategory): string {
  return EXPENSE_CATEGORIES.find((c) => c.id === id)?.label ?? id;
}

export function recordTotalYen(r: AttendanceRecord): number {
  return r.ticketYen + r.chekiYen + r.goodsYen + r.transportYen + r.otherYen;
}

/** 参戦記録を支出の行に分ける（支出管理の一覧と集計で使う） */
export interface ExpenseLine {
  key: string;
  date: ISODate;
  category: ExpenseCategory;
  title: string;
  amountYen: number;
  source: 'record' | 'expense';
  sourceId: ID;
}
export function toExpenseLines(records: AttendanceRecord[], expenses: Expense[]): ExpenseLine[] {
  const lines: ExpenseLine[] = [];
  for (const r of records) {
    const parts: [ExpenseCategory, number][] = [
      ['ticket', r.ticketYen],
      ['cheki', r.chekiYen],
      ['goods', r.goodsYen],
      ['transport', r.transportYen],
      ['other', r.otherYen],
    ];
    for (const [category, amountYen] of parts) {
      if (amountYen > 0)
        lines.push({ key: `${r.id}:${category}`, date: r.date, category, title: r.title, amountYen, source: 'record', sourceId: r.id });
    }
  }
  for (const e of expenses)
    lines.push({ key: e.id, date: e.date, category: e.category, title: e.title, amountYen: e.amountYen, source: 'expense', sourceId: e.id });
  return lines.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.key.localeCompare(b.key)));
}

export interface PeriodSummary {
  attendanceCount: number;
  chekiCount: number;
  totalYen: number;
  byCategory: Record<ExpenseCategory, number>;
  /** グループごとの参戦回数（記録に複数グループがあればそれぞれ1回） */
  attendanceByGroup: { groupId: ID; count: number }[];
  /** メンバーごとのチェキ枚数（記録の枚数を、その日に推したメンバーで等分しない。先頭のメンバーに付ける） */
  chekiByMember: { memberId: ID; count: number }[];
}

export function inPeriod(date: ISODate, from: ISODate, to: ISODate): boolean {
  return date >= from && date <= to;
}

export function summarize(records: AttendanceRecord[], expenses: Expense[], from: ISODate, to: ISODate): PeriodSummary {
  const rs = records.filter((r) => inPeriod(r.date, from, to));
  const es = expenses.filter((e) => inPeriod(e.date, from, to));
  const byCategory = Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c.id, 0])) as Record<ExpenseCategory, number>;
  for (const line of toExpenseLines(rs, es)) byCategory[line.category] += line.amountYen;
  const totalYen = Object.values(byCategory).reduce((a, b) => a + b, 0);

  const g = new Map<ID, number>();
  const m = new Map<ID, number>();
  for (const r of rs) {
    for (const id of r.groupIds) g.set(id, (g.get(id) ?? 0) + 1);
    const first = r.memberIds[0];
    if (first && r.chekiCount > 0) m.set(first, (m.get(first) ?? 0) + r.chekiCount);
  }
  const sortDesc = <K extends string>(map: Map<ID, number>, key: K) =>
    [...map.entries()].sort((a, b) => b[1] - a[1]).map(([id, count]) => ({ [key]: id, count }) as { [P in K]: ID } & { count: number });

  return {
    attendanceCount: rs.length,
    chekiCount: rs.reduce((a, r) => a + r.chekiCount, 0),
    totalYen,
    byCategory,
    attendanceByGroup: sortDesc(g, 'groupId'),
    chekiByMember: sortDesc(m, 'memberId'),
  };
}

export function monthRange(year: number, month: number): [ISODate, ISODate] {
  const last = new Date(year, month, 0).getDate();
  const mm = String(month).padStart(2, '0');
  return [`${year}-${mm}-01`, `${year}-${mm}-${String(last).padStart(2, '0')}`];
}
export function yearRange(year: number): [ISODate, ISODate] {
  return [`${year}-01-01`, `${year}-12-31`];
}

/** 1年の月ごとの支出合計と参戦回数（棒グラフ用） */
export function monthlySeries(records: AttendanceRecord[], expenses: Expense[], year: number) {
  return Array.from({ length: 12 }, (_, i) => {
    const [from, to] = monthRange(year, i + 1);
    const s = summarize(records, expenses, from, to);
    return { month: i + 1, totalYen: s.totalYen, attendanceCount: s.attendanceCount, chekiCount: s.chekiCount };
  });
}

/** 近い誕生日の順に並べる（days 日以内） */
export function upcomingBirthdays(members: Member[], today: ISODate, days: number) {
  return members
    .filter((m) => m.status === 'active' && m.birthday)
    .map((m) => ({ member: m, inDays: daysUntilBirthday(today, m.birthday!.month, m.birthday!.day) }))
    .filter((x) => x.inDays <= days)
    .sort((a, b) => a.inDays - b.inDays || a.member.kana.localeCompare(b.member.kana, 'ja'));
}
