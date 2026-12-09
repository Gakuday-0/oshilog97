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
 * このチェキの金額のうち、つないだ参戦記録の「チェキ代」に入っている額。
 * 記録につないでいなければ 0。前の版のデータ（includedYen が無い）は、金額がまるごと入っているとみなす。
 */
export function chekiIncludedYen(c: Pick<Cheki, 'recordId' | 'priceYen' | 'includedYen'>): number {
  if (!c.recordId) return 0;
  const p = c.priceYen ?? 0;
  return Math.max(0, Math.min(p, c.includedYen ?? p));
}
/** 記録のチェキ代のうち、まだどのチェキにも割り当てていない額（exceptId のチェキは数えない） */
export function recordChekiRoom(r: AttendanceRecord, chekis: Pick<Cheki, 'id' | 'recordId' | 'priceYen' | 'includedYen'>[], exceptId?: ID): number {
  let used = 0;
  for (const c of chekis) if (c.recordId === r.id && c.id !== exceptId) used += chekiIncludedYen(c);
  return Math.max(0, r.chekiYen - used);
}

/** つなぐとき：'add' 記録のチェキ代に足す／'keep' 記録のチェキ代に入っているものとする。'' は決まりどおり */
export type ChekiLinkChoice = '' | 'add' | 'keep';
/** 外すとき：'subtract' 記録のチェキ代から引く／'keep' そのまま */
export type ChekiUnlinkChoice = '' | 'subtract' | 'keep';
/** つないだまま金額を変えたとき：'sync' 記録のチェキ代も直す／'keep' そのまま */
export type ChekiSyncChoice = '' | 'sync' | 'keep';
export interface ChekiMoneyChoices {
  link?: ChekiLinkChoice;
  unlink?: ChekiUnlinkChoice;
  sync?: ChekiSyncChoice;
}
export interface ChekiMoneyPlan {
  /** つなぐ先の記録に、この金額をどう入れるか。room：記録のチェキ代のうち、まだほかのチェキに割り当てていない額 */
  link?: { record: AttendanceRecord; price: number; room: number; add: boolean };
  /** 前の記録から外すとき。amount：記録のチェキ代から引ける額（このチェキの分） */
  unlink?: { record: AttendanceRecord; amount: number; subtract: boolean };
  /** つないだまま金額を変えたとき。before：記録に入っていた額／after：新しい金額 */
  sync?: { record: AttendanceRecord; before: number; after: number; delta: number; room: number; apply: boolean };
  /** 記録のチェキ代の直し方 */
  adjust: { recordId: ID; deltaYen: number }[];
  /** 保存するチェキの includedYen。'unchanged' は前のまま（金額もつなぎ先も変わっていない） */
  includedYen: number | undefined | 'unchanged';
  /** 記録のチェキ代とは別に、このチェキの金額として数える額 */
  extraYen: number;
}

/**
 * チェキの金額と参戦記録のチェキ代を、チェキ1枚ごとに合わせる決まり（登録・編集で同じ）。
 * - つなぐ：記録のチェキ代に、まだほかのチェキに割り当てていない額がこの金額以上あれば「もう入っている」。足りなければ「足す」が既定
 *   （同じ記録に2枚目・3枚目をつなぐときも、1枚ずつ判断する。足さないときは、入りきらない分を別に数える＝消えない）
 * - 外す：このチェキの分として記録に入れていた額を引くのが既定（関係のないチェキ代は引かない）
 * - つないだまま金額を変える：記録のチェキ代も同じだけ直すのが既定
 * 画面はこれで中身を見せ、保存（リポジトリ）は最新のデータでもう一度これを使う。
 */
export function planChekiMoney(args: {
  /** 編集のとき、保存してあったチェキ */
  before?: Pick<Cheki, 'id' | 'recordId' | 'priceYen' | 'includedYen'>;
  priceYen: number | undefined;
  recordId: ID | undefined;
  records: AttendanceRecord[];
  chekis: Pick<Cheki, 'id' | 'recordId' | 'priceYen' | 'includedYen'>[];
  choices?: ChekiMoneyChoices;
}): ChekiMoneyPlan {
  const { before, records, chekis } = args;
  const choices = args.choices ?? {};
  const p = Math.max(0, args.priceYen ?? 0);
  const find = (id?: ID) => (id ? records.find((r) => r.id === id) : undefined);
  const from = find(before?.recordId);
  const to = find(args.recordId);
  const beforeIncluded = from && before ? chekiIncludedYen(before) : 0;
  const adjust: ChekiMoneyPlan['adjust'] = [];

  // 同じ記録につないだまま
  if (from && to && from.id === to.id) {
    if (p === (before?.priceYen ?? 0)) return { adjust, includedYen: 'unchanged', extraYen: p - beforeIncluded };
    const room = recordChekiRoom(to, chekis, before?.id);
    const apply = choices.sync ? choices.sync === 'sync' : true;
    let included: number;
    let delta = 0;
    if (apply) {
      delta = Math.max(p - beforeIncluded, -to.chekiYen);
      if (delta !== 0) adjust.push({ recordId: to.id, deltaYen: delta });
      included = p;
    } else included = Math.min(p, room);
    return { sync: { record: to, before: beforeIncluded, after: p, delta, room, apply }, adjust, includedYen: included, extraYen: p - included };
  }

  let unlink: ChekiMoneyPlan['unlink'];
  if (from) {
    const amount = Math.min(beforeIncluded, from.chekiYen);
    if (amount > 0) {
      const subtract = choices.unlink ? choices.unlink === 'subtract' : true;
      if (subtract) adjust.push({ recordId: from.id, deltaYen: -amount });
      unlink = { record: from, amount, subtract };
    }
  }
  if (!to) return { ...(unlink ? { unlink } : {}), adjust, includedYen: undefined, extraYen: p };
  if (p === 0) return { ...(unlink ? { unlink } : {}), adjust, includedYen: 0, extraYen: 0 };
  const room = recordChekiRoom(to, chekis, before?.id);
  const add = choices.link ? choices.link === 'add' : room < p;
  const included = add ? p : Math.min(p, room);
  if (add) adjust.push({ recordId: to.id, deltaYen: p });
  return { ...(unlink ? { unlink } : {}), link: { record: to, price: p, room, add }, adjust, includedYen: included, extraYen: p - included };
}

/** 参戦記録を支出の行に分ける（支出管理の一覧と集計で使う） */
export interface ExpenseLine {
  key: string;
  date: ISODate;
  category: ExpenseCategory;
  title: string;
  amountYen: number;
  /** record：参戦記録の費用 / expense：支出管理で入れた支出 / cheki：チェキの金額（記録につながっていない、または記録のチェキ代に入っていない分） */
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
    if (!c.priceYen) continue;
    const name = c.eventName ? `チェキ（${c.eventName}）` : 'チェキ';
    if (linkedRecordId(c, recIds)) {
      // 記録につないだチェキ：記録のチェキ代に入っていない分だけを足す（入っている分は記録の金額で数える）
      const extra = c.priceYen - chekiIncludedYen(c);
      if (extra > 0) lines.push({ key: `cheki:${c.id}`, date: c.takenOn, category: 'cheki', title: `${name}・記録のチェキ代とは別`, amountYen: extra, source: 'cheki', sourceId: c.id });
      continue;
    }
    lines.push({ key: `cheki:${c.id}`, date: c.takenOn, category: 'cheki', title: name, amountYen: c.priceYen, source: 'cheki', sourceId: c.id });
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
