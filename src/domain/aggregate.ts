import type { AttendanceRecord, Cheki, Expense, ExpenseCategory, ID, ISODate, Member } from './types';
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

/*
 * チェキの枚数とお金の決まり（二重に数えないため）
 * 枚数は3つを分けて数える。
 * - 撮った枚数（実物）：参戦記録の「撮影した枚数」がもと。記録につないだアルバムの画像がそれより多ければ、画像の数にする。
 *   記録につながっていないアルバムの画像は、1枚ずつ数える。
 * - メンバーごとの延べ枚数：内訳（chekiShots）の各行を、写っているメンバーそれぞれに数える。
 *   2人が写った1枚は、実物は1枚、2人それぞれの延べ枚数に1枚ずつ。なので延べの合計は実物より多くなることがある。
 * - メンバー未設定：撮った枚数（実物）−内訳の合計（実物）。延べからは引かない。
 * - アルバム登録枚数：アルバムに画像を入れた数（撮った枚数とは別。全部を撮影して入れるとは限らない）。
 * お金
 * - チェキ代：参戦記録の「チェキ代」がもと。記録につないだ画像の金額は記録に含まれるとみなして足さない。
 *   つなぐとき・外すときに、記録のチェキ代に足す／引くかを利用者に選んでもらう（画面と窓口の adjustRecordYen）。
 *   記録につながっていない画像の金額だけ、支出（チェキ）として足す。
 * - 参戦記録を消すと、つないでいたチェキは残り、つながりが外れる。その金額は支出（チェキ）として数えるようになる。
 * - 支出管理で手で入れた支出は、そのまま足す（同じ日の記録と重なりそうなときは画面で注意を出す）。
 */

/** 記録につながっている（つながり先の記録がある）か */
function linkedRecordId(c: Cheki, recordIds: Set<ID>): ID | undefined {
  return c.recordId && recordIds.has(c.recordId) ? c.recordId : undefined;
}

/** 参戦記録1件の撮った枚数（記録の枚数と、つないだ画像の数の多いほう） */
export function recordChekiTaken(r: AttendanceRecord, linkedImages: number): number {
  return Math.max(r.chekiCount, linkedImages);
}

/** 内訳の合計（実物の枚数。メンバー未設定の分は入らない） */
export function assignedChekiCount(r: Pick<AttendanceRecord, 'chekiShots'>): number {
  return r.chekiShots.reduce((a, x) => a + (x.memberIds.length > 0 ? x.count : 0), 0);
}
/** 記録のメンバー未設定の枚数（撮った枚数 − 内訳の合計） */
export function unassignedChekiCount(r: Pick<AttendanceRecord, 'chekiShots' | 'chekiCount'>, linkedImages = 0): number {
  return Math.max(0, Math.max(r.chekiCount, linkedImages) - assignedChekiCount(r));
}
/** メンバーごとの延べ枚数（2人で写った1枚は、それぞれに1枚） */
export function memberChekiCounts(r: Pick<AttendanceRecord, 'chekiShots'>): Map<ID, number> {
  const m = new Map<ID, number>();
  for (const s of r.chekiShots) for (const id of new Set(s.memberIds)) if (s.count > 0) m.set(id, (m.get(id) ?? 0) + s.count);
  return m;
}
/** 内訳を整える（0枚の行・空の行を除き、同じ顔ぶれの行はまとめる） */
export function normalizeShots(shots: { memberIds: ID[]; count: number }[]): { memberIds: ID[]; count: number }[] {
  const byKey = new Map<string, { memberIds: ID[]; count: number }>();
  for (const s of shots) {
    const ids = [...new Set(s.memberIds)].sort();
    const n = Math.max(0, Math.floor(s.count));
    if (!ids.length || !n) continue;
    const k = ids.join('+');
    const cur = byKey.get(k);
    if (cur) cur.count += n;
    else byKey.set(k, { memberIds: ids, count: n });
  }
  return [...byKey.values()];
}
/**
 * チェキを参戦記録につなぐ／外すときの、記録のチェキ代への影響。
 * - つなぐ：記録のチェキ代にこのチェキの金額が入っていなければ、足すかを聞く（入っていなければ支出から消えてしまうため）
 * - 外す：記録のチェキ代から引くかを聞く（引かなければ、チェキの金額と記録の両方で二重に数える）
 */
export function linkPriceChange(price: number | undefined, from: AttendanceRecord | undefined, to: AttendanceRecord | undefined): { link?: { record: AttendanceRecord; price: number }; unlink?: { record: AttendanceRecord; price: number } } | undefined {
  const p = price ?? 0;
  if (p <= 0 || from?.id === to?.id) return undefined;
  return { ...(to ? { link: { record: to, price: p } } : {}), ...(from ? { unlink: { record: from, price: p } } : {}) };
}

/** 参戦記録を支出の行に分ける（支出管理の一覧と集計で使う） */
export interface ExpenseLine {
  key: string;
  date: ISODate;
  category: ExpenseCategory;
  title: string;
  amountYen: number;
  /** record：参戦記録の費用 / expense：支出管理で入れた支出 / cheki：記録につながっていないチェキの金額 */
  source: 'record' | 'expense' | 'cheki';
  sourceId: ID;
}
export function toExpenseLines(records: AttendanceRecord[], expenses: Expense[], chekis: Cheki[] = [], allRecordIds?: Set<ID>): ExpenseLine[] {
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
  const recIds = allRecordIds ?? new Set(records.map((r) => r.id));
  for (const c of chekis) {
    if (linkedRecordId(c, recIds) || !c.priceYen) continue;
    lines.push({ key: `cheki:${c.id}`, date: c.takenOn, category: 'cheki', title: c.eventName ? `チェキ（${c.eventName}）` : 'チェキ', amountYen: c.priceYen, source: 'cheki', sourceId: c.id });
  }
  return lines.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.key.localeCompare(b.key)));
}

export interface PeriodSummary {
  attendanceCount: number;
  /** 撮った枚数（上の決まり） */
  chekiCount: number;
  /** アルバムに入れた画像の数 */
  albumCount: number;
  totalYen: number;
  byCategory: Record<ExpenseCategory, number>;
  /** グループごとの参戦回数（記録に複数グループがあればそれぞれ1回） */
  attendanceByGroup: { groupId: ID; count: number }[];
  /** メンバーごとの延べ枚数（記録の内訳と、記録につながっていない画像のメンバー。2人で写った1枚はそれぞれに1枚） */
  chekiByMember: { memberId: ID; count: number }[];
  /** メンバーが決まっていない枚数（実物） */
  chekiUnassigned: number;
}

export function inPeriod(date: ISODate, from: ISODate, to: ISODate): boolean {
  return date >= from && date <= to;
}

export function summarize(records: AttendanceRecord[], expenses: Expense[], from: ISODate, to: ISODate, chekis: Cheki[] = []): PeriodSummary {
  const allIds = new Set(records.map((r) => r.id));
  const rs = records.filter((r) => inPeriod(r.date, from, to));
  const es = expenses.filter((e) => inPeriod(e.date, from, to));
  const cs = chekis.filter((c) => inPeriod(c.takenOn, from, to));
  const byCategory = Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c.id, 0])) as Record<ExpenseCategory, number>;
  for (const line of toExpenseLines(rs, es, cs, allIds)) byCategory[line.category] += line.amountYen;
  const totalYen = Object.values(byCategory).reduce((a, b) => a + b, 0);

  const linkedCount = new Map<ID, number>();
  for (const c of chekis) {
    const rid = linkedRecordId(c, allIds);
    if (rid) linkedCount.set(rid, (linkedCount.get(rid) ?? 0) + 1);
  }

  const g = new Map<ID, number>();
  const m = new Map<ID, number>();
  let chekiCount = 0;
  let unassigned = 0;
  for (const r of rs) {
    for (const id of r.groupIds) g.set(id, (g.get(id) ?? 0) + 1);
    const linked = linkedCount.get(r.id) ?? 0;
    chekiCount += recordChekiTaken(r, linked);
    for (const [id, n] of memberChekiCounts(r)) m.set(id, (m.get(id) ?? 0) + n);
    unassigned += unassignedChekiCount(r, linked);
  }
  for (const c of cs) {
    if (linkedRecordId(c, allIds)) continue;
    chekiCount += 1;
    if (c.memberIds.length === 0) unassigned += 1;
    for (const id of new Set(c.memberIds)) m.set(id, (m.get(id) ?? 0) + 1);
  }
  const sortDesc = <K extends string>(map: Map<ID, number>, key: K) =>
    [...map.entries()].sort((a, b) => b[1] - a[1]).map(([id, count]) => ({ [key]: id, count }) as { [P in K]: ID } & { count: number });

  return {
    attendanceCount: rs.length,
    chekiCount,
    albumCount: cs.length,
    totalYen,
    byCategory,
    attendanceByGroup: sortDesc(g, 'groupId'),
    chekiByMember: sortDesc(m, 'memberId'),
    chekiUnassigned: unassigned,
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
export function monthlySeries(records: AttendanceRecord[], expenses: Expense[], year: number, chekis: Cheki[] = []) {
  return Array.from({ length: 12 }, (_, i) => {
    const [from, to] = monthRange(year, i + 1);
    const s = summarize(records, expenses, from, to, chekis);
    return { month: i + 1, totalYen: s.totalYen, attendanceCount: s.attendanceCount, chekiCount: s.chekiCount };
  });
}

/** 近い誕生日の順に並べる（days 日以内） */
/**
 * 同じ日の参戦記録と重なりそうな支出か（支出管理で手で入れるときの注意）。
 * 記録にその分類の金額が入っていれば重なる可能性がある。
 */
export function overlapsRecord(records: AttendanceRecord[], date: ISODate, category: ExpenseCategory): AttendanceRecord | undefined {
  const key: Partial<Record<ExpenseCategory, keyof AttendanceRecord>> = { ticket: 'ticketYen', cheki: 'chekiYen', goods: 'goodsYen', transport: 'transportYen' };
  const f = key[category];
  if (!f) return undefined;
  return records.find((r) => r.date === date && (r[f] as number) > 0);
}

export function upcomingBirthdays(members: Member[], today: ISODate, days: number) {
  return members
    .filter((m) => m.status === 'active' && m.birthday)
    .map((m) => ({ member: m, inDays: daysUntilBirthday(today, m.birthday!.month, m.birthday!.day) }))
    .filter((x) => x.inDays <= days)
    .sort((a, b) => a.inDays - b.inDays || a.member.kana.localeCompare(b.member.kana, 'ja'));
}
