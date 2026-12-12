/**
 * 保存する値の確かめ（画面だけでなく、データの窓口でも必ず通す）。
 * Supabase に移すときは、同じ決まりを表の check 制約と保存の関数（RPC）にも書く（src/data/supabase/README.md の D06）。
 *
 * - 枚数・金額は 0 以上の整数。上限は 金額 1,000万円・枚数 9,999枚（打ちまちがいで桁がずれたものを止める）
 * - 日付は実在する 'YYYY-MM-DD'
 * - チェキの内訳の合計（実物）は、撮影した枚数を超えない
 * - 記録につないだチェキの「記録に入っている金額」は、そのチェキの金額を超えない
 */
import type { AttendanceRecord, Cheki, ChekiShot, Expense, ExpenseCategory, OshiEntry } from './types';

export const MAX_YEN = 10_000_000;
export const MAX_COUNT = 9_999;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export function isValidDate(s: unknown): s is string {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isYen = (v: unknown) => isInt(v) && v >= 0 && v <= MAX_YEN;
const isCount = (v: unknown) => isInt(v) && v >= 0 && v <= MAX_COUNT;
const isStr = (v: unknown): v is string => typeof v === 'string';
const isId = (v: unknown): v is string => isStr(v) && v.length > 0;
const isIdList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isId);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

const YEN_MSG = `金額は 0円から ${MAX_YEN.toLocaleString('ja-JP')}円までの整数で入れてください`;
const COUNT_MSG = `枚数は 0枚から ${MAX_COUNT.toLocaleString('ja-JP')}枚までの整数で入れてください`;

/** チェキの内訳の1行がおかしければ文を返す */
function shotProblem(x: unknown): string | undefined {
  if (!isObj(x) || !isIdList(x.memberIds) || !x.memberIds.length) return 'チェキの内訳に、メンバーの入っていない行があります';
  if (!isCount(x.count) || x.count === 0) return COUNT_MSG;
  return undefined;
}

type RecordInput = Omit<AttendanceRecord, 'id' | 'createdAt' | 'updatedAt'>;
/** 参戦記録の値がおかしければ、画面に出す文を返す */
export function recordProblem(r: RecordInput): string | undefined {
  if (!isValidDate(r.date)) return '日付を正しく入れてください';
  if (!isStr(r.title) || !r.title.trim()) return 'イベント名を入れてください';
  for (const k of ['ticketYen', 'chekiYen', 'goodsYen', 'transportYen', 'otherYen'] as const) if (!isYen(r[k])) return YEN_MSG;
  if (!isCount(r.chekiCount)) return COUNT_MSG;
  if (!isIdList(r.groupIds) || !isIdList(r.memberIds)) return 'グループ・メンバーの指定がおかしくなっています';
  if (!Array.isArray(r.chekiShots)) return 'チェキの内訳がおかしくなっています';
  for (const x of r.chekiShots) {
    const p = shotProblem(x);
    if (p) return p;
  }
  const physical = (r.chekiShots as ChekiShot[]).reduce((a, x) => a + x.count, 0);
  if (physical > r.chekiCount) return `チェキの内訳（${physical}枚）が、撮影した枚数（${r.chekiCount}枚）より多くなっています`;
  return undefined;
}

type ChekiInput = Omit<Cheki, 'id' | 'createdAt' | 'updatedAt' | 'imageKey' | 'thumbKey'>;
/** チェキの情報の値がおかしければ文を返す */
export function chekiProblem(c: ChekiInput): string | undefined {
  if (!isValidDate(c.takenOn)) return '撮った日を正しく入れてください';
  if (!isIdList(c.memberIds)) return 'メンバーの指定がおかしくなっています';
  if (c.priceYen !== undefined && !isYen(c.priceYen)) return YEN_MSG;
  if (c.includedYen !== undefined) {
    if (!isYen(c.includedYen)) return YEN_MSG;
    if (c.includedYen > (c.priceYen ?? 0)) return '記録のチェキ代に入れる金額が、チェキの金額より多くなっています';
  }
  if (!isStr(c.eventName) || !isStr(c.memo) || !Array.isArray(c.tags) || !c.tags.every(isStr)) return 'チェキの情報がおかしくなっています';
  if (c.memberGroups !== undefined && (!isObj(c.memberGroups) || !Object.values(c.memberGroups).every(isId))) return 'メンバーの所属の指定がおかしくなっています';
  return undefined;
}

const EXPENSE_CATEGORIES: ExpenseCategory[] = ['ticket', 'cheki', 'goods', 'transport', 'online', 'gift', 'other'];
type ExpenseInput = Omit<Expense, 'id' | 'createdAt' | 'updatedAt'>;
/** 支出の値がおかしければ文を返す */
export function expenseProblem(e: ExpenseInput): string | undefined {
  if (!isValidDate(e.date)) return '日付を正しく入れてください';
  if (!EXPENSE_CATEGORIES.includes(e.category)) return '分類を選んでください';
  if (!isYen(e.amountYen)) return YEN_MSG;
  if (!isStr(e.title) || !isStr(e.memo)) return '支出の情報がおかしくなっています';
  return undefined;
}

/* ---------- 保存データを読むときの確かめ（行ごと。壊れた行だけを外す） ---------- */

const rowBase = (x: unknown): x is Record<string, unknown> => isObj(x) && isId(x.id) && isStr(x.createdAt);

/** 参戦記録の行として読めるか（読むときは、題名が空などの軽いものは通す） */
export function isRecordRow(x: unknown): boolean {
  if (!rowBase(x)) return false;
  if (!isValidDate(x.date) || !isStr(x.title)) return false;
  for (const k of ['ticketYen', 'chekiYen', 'goodsYen', 'transportYen', 'otherYen', 'chekiCount']) if (!isInt(x[k]) || (x[k] as number) < 0) return false;
  if (!isIdList(x.groupIds) || !isIdList(x.memberIds)) return false;
  return true;
}
export function isChekiRow(x: unknown): boolean {
  if (!rowBase(x)) return false;
  if (!isId(x.imageKey) || !isValidDate(x.takenOn) || !isIdList(x.memberIds)) return false;
  if (x.priceYen !== undefined && (!isInt(x.priceYen) || x.priceYen < 0)) return false;
  if (!Array.isArray(x.tags)) return false;
  return true;
}
export function isExpenseRow(x: unknown): boolean {
  return rowBase(x) && isValidDate(x.date) && isInt(x.amountYen) && (x.amountYen as number) >= 0 && isStr(x.category);
}
export function isOshiRow(x: unknown): boolean {
  return (
    rowBase(x) &&
    (x.targetType === 'member' || x.targetType === 'group') &&
    isId(x.targetId) &&
    ((x as Partial<OshiEntry>).level === 'main' || x.level === 'oshi' || x.level === 'interested')
  );
}
