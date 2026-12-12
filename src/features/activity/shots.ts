import { normalizeShots } from '../../domain/aggregate';
import type { ChekiShot, ID } from '../../domain/types';
import type { NewRecord } from '../../data/repositories';

/*
 * 参戦記録の入力での、チェキの内訳の扱い。
 * - 内訳は「推したメンバー」とは別の情報。対バンで推し以外の人と撮った分も入れられる（その日の出演グループのメンバー）。
 * - 1人で写ったものは「メンバーごとの行」、2人以上で写ったものは「いっしょに写った行」。
 * - いっしょに写った行は、いつも2人以上（2人より少なくできない）。
 * - 内訳の合計（実物）が撮影した枚数を超えたら、撮影した枚数も増やす。
 * - 推したメンバーが1人のときは、はじめは全部をその人の枚数にする（撮影した枚数を変えるとついていく）。
 *   内訳を手で直したら、ついていくのをやめる（5枚のうち3枚だけ推しと、などを直せる）。
 */

/** そのメンバーが1人で写った枚数 */
export const soloCount = (shots: ChekiShot[], id: ID) => shots.filter((x) => x.memberIds.length === 1 && x.memberIds[0] === id).reduce((a, x) => a + x.count, 0);
/** いっしょに写った行（2人以上）。画面では行の番号で扱う */
export const togetherRows = (shots: ChekiShot[]) => shots.map((x, i) => ({ ...x, i })).filter((x) => x.memberIds.length >= 2);
/** 内訳の合計（実物） */
export const shotsTotal = (shots: ChekiShot[]) => shots.reduce((a, x) => a + (x.memberIds.length ? x.count : 0), 0);
/** 内訳に出す人：推したメンバー＋内訳に入っている人（推し以外）＋「ほかのメンバー」で足した人 */
export function breakdownIds(x: Pick<NewRecord, 'memberIds' | 'chekiShots'>, extra: ID[] = []): ID[] {
  return [...new Set([...x.memberIds, ...x.chekiShots.flatMap((s) => s.memberIds), ...extra])];
}

/** 推したメンバーが1人で、内訳がまだ「全部その人」のまま（撮影した枚数を変えるとついていく） */
export function followsTotal(x: Pick<NewRecord, 'memberIds' | 'chekiShots' | 'chekiCount'>): boolean {
  if (x.memberIds.length !== 1) return false;
  const id = x.memberIds[0]!;
  if (x.chekiShots.length === 0) return x.chekiCount === 0;
  return x.chekiShots.length === 1 && x.chekiShots[0]!.memberIds.length === 1 && x.chekiShots[0]!.memberIds[0] === id && x.chekiShots[0]!.count === x.chekiCount;
}
const allTo = (id: ID, n: number): ChekiShot[] => (n > 0 ? [{ memberIds: [id], count: n }] : []);
const grow = (x: NewRecord, shots: ChekiShot[]): NewRecord => ({ ...x, chekiShots: shots, chekiCount: Math.max(x.chekiCount, shotsTotal(shots)) });

/** 1人で写った枚数を変える */
export function setSolo(x: NewRecord, id: ID, n: number): NewRecord {
  const rest = x.chekiShots.filter((s) => !(s.memberIds.length === 1 && s.memberIds[0] === id));
  return grow(x, n > 0 ? [...rest, { memberIds: [id], count: n }] : rest);
}
/** いっしょに写った行を足す（はじめは内訳に出ている人の先頭2人・1枚） */
export function addTogether(x: NewRecord, candidates: ID[] = breakdownIds(x)): NewRecord {
  if (candidates.length < 2) return x;
  return grow(x, [...x.chekiShots, { memberIds: candidates.slice(0, 2), count: 1 }]);
}
/** いっしょに写った行の枚数を変える（0にすると行を消す） */
export function setTogetherCount(x: NewRecord, i: number, n: number): NewRecord {
  return grow(x, n > 0 ? x.chekiShots.map((s, j) => (j === i ? { ...s, count: n } : s)) : x.chekiShots.filter((_, j) => j !== i));
}
/** いっしょに写った行のメンバーを入れる／外す（2人より少なくはしない）。並びは内訳に出ている順 */
export function toggleTogetherMember(x: NewRecord, i: number, id: ID, order: ID[] = breakdownIds(x)): NewRecord {
  return {
    ...x,
    chekiShots: x.chekiShots.map((s, j) => {
      if (j !== i) return s;
      const has = s.memberIds.includes(id);
      if (has && s.memberIds.length <= 2) return s;
      const next = has ? s.memberIds.filter((m) => m !== id) : [...s.memberIds, id];
      return { ...s, memberIds: [...order.filter((m) => next.includes(m)), ...next.filter((m) => !order.includes(m))] };
    }),
  };
}
export function removeTogether(x: NewRecord, i: number): NewRecord {
  return { ...x, chekiShots: x.chekiShots.filter((_, j) => j !== i) };
}

/** 内訳から人を外す（いっしょに写った行が1人になったら、その人の1人の行にまとめる） */
export function dropFromShots(shots: ChekiShot[], drop: Set<ID>): ChekiShot[] {
  return normalizeShots(shots.map((s) => ({ ...s, memberIds: s.memberIds.filter((id) => !drop.has(id)) })));
}

/**
 * 推したメンバーを変えたとき。内訳は推しとは別の情報なので、手で入れた内訳はそのまま。
 * - 内訳が「全部その人」のまま（自動で入れたもの）なら、新しく1人だけになった人に付けかえる。
 *   その人を残したまま2人以上にしたら、その人の1人の枚数として残す（画面に出ていた数を消さない）。その人を外したら自動の分は外す
 * - 新しく1人だけになり、内訳がまだ空なら、全部をその人にする
 */
export function withMembers(x: NewRecord, ids: ID[]): NewRecord {
  const auto = followsTotal(x);
  const base = auto ? [] : x.chekiShots;
  if (ids.length === 1 && (auto || base.length === 0)) return { ...x, memberIds: ids, chekiShots: allTo(ids[0]!, x.chekiCount) };
  if (auto && ids.length >= 2 && ids.includes(x.memberIds[0]!)) return { ...x, memberIds: ids };
  return { ...x, memberIds: ids, chekiShots: base };
}
/** 撮影した枚数を変えたとき（推しが1人で、内訳がついていく形なら、その人の枚数も） */
export function withTotal(x: NewRecord, n: number): NewRecord {
  if (followsTotal(x)) return { ...x, chekiCount: n, chekiShots: allTo(x.memberIds[0]!, n) };
  return { ...x, chekiCount: n };
}
/** 保存する形（同じ顔ぶれの行をまとめ、0枚の行を除く）。推し以外の人の行も残す */
export function finalShots(x: NewRecord): ChekiShot[] {
  return normalizeShots(x.chekiShots);
}
