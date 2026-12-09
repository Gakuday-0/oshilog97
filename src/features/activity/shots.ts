import { normalizeShots } from '../../domain/aggregate';
import type { ChekiShot, ID } from '../../domain/types';
import type { NewRecord } from '../../data/repositories';

/*
 * 参戦記録の入力での、チェキの内訳の扱い。
 * - 1人で写ったものは「メンバーごとの行」、2人以上で写ったものは「いっしょに写った行」。
 * - いっしょに写った行は、いつも2人以上（2人より少なくできない）。
 * - 内訳の合計（実物）が撮影した枚数を超えたら、撮影した枚数も増やす。
 */

/** そのメンバーが1人で写った枚数 */
export const soloCount = (shots: ChekiShot[], id: ID) => shots.filter((x) => x.memberIds.length === 1 && x.memberIds[0] === id).reduce((a, x) => a + x.count, 0);
/** いっしょに写った行（2人以上）。画面では行の番号で扱う */
export const togetherRows = (shots: ChekiShot[]) => shots.map((x, i) => ({ ...x, i })).filter((x) => x.memberIds.length >= 2);
/** 内訳の合計（実物） */
export const shotsTotal = (shots: ChekiShot[]) => shots.reduce((a, x) => a + (x.memberIds.length ? x.count : 0), 0);

/** 1人で写った枚数を変える */
export function setSolo(x: NewRecord, id: ID, n: number): NewRecord {
  const rest = x.chekiShots.filter((s) => !(s.memberIds.length === 1 && s.memberIds[0] === id));
  const shots = n > 0 ? [...rest, { memberIds: [id], count: n }] : rest;
  return { ...x, chekiShots: shots, chekiCount: Math.max(x.chekiCount, shotsTotal(shots)) };
}
/** いっしょに写った行を足す（はじめは推したメンバーの先頭2人・1枚） */
export function addTogether(x: NewRecord): NewRecord {
  if (x.memberIds.length < 2) return x;
  const shots = [...x.chekiShots, { memberIds: x.memberIds.slice(0, 2), count: 1 }];
  return { ...x, chekiShots: shots, chekiCount: Math.max(x.chekiCount, shotsTotal(shots)) };
}
/** いっしょに写った行の枚数を変える（0にすると行を消す） */
export function setTogetherCount(x: NewRecord, i: number, n: number): NewRecord {
  const shots = n > 0 ? x.chekiShots.map((s, j) => (j === i ? { ...s, count: n } : s)) : x.chekiShots.filter((_, j) => j !== i);
  return { ...x, chekiShots: shots, chekiCount: Math.max(x.chekiCount, shotsTotal(shots)) };
}
/** いっしょに写った行のメンバーを入れる／外す（2人より少なくはしない） */
export function toggleTogetherMember(x: NewRecord, i: number, id: ID): NewRecord {
  return {
    ...x,
    chekiShots: x.chekiShots.map((s, j) => {
      if (j !== i) return s;
      const has = s.memberIds.includes(id);
      if (has && s.memberIds.length <= 2) return s;
      return { ...s, memberIds: has ? s.memberIds.filter((m) => m !== id) : x.memberIds.filter((m) => m === id || s.memberIds.includes(m)) };
    }),
  };
}
export function removeTogether(x: NewRecord, i: number): NewRecord {
  return { ...x, chekiShots: x.chekiShots.filter((_, j) => j !== i) };
}

/**
 * 推したメンバーを変えたとき。
 * - 1人だけ：その人が1人で写った枚数＝撮影した枚数（いっしょに写った行は消す）
 * - 外した人は、内訳からも外す（いっしょに写った行が1人になったら、その人の1人の行にまとめる）
 */
export function withMembers(x: NewRecord, ids: ID[]): NewRecord {
  if (ids.length === 1) return { ...x, memberIds: ids, chekiShots: x.chekiCount > 0 ? [{ memberIds: [ids[0]!], count: x.chekiCount }] : [] };
  if (ids.length === 0) return { ...x, memberIds: ids, chekiShots: [] };
  const keep = new Set(ids);
  const shots: ChekiShot[] = [];
  for (const s of x.chekiShots) {
    const m = s.memberIds.filter((id) => keep.has(id));
    if (!m.length) continue;
    if (m.length === 1 && s.memberIds.length >= 2) {
      // いっしょに写った相手が外れた：残った人の1人の行に足す
      const solo = shots.find((t) => t.memberIds.length === 1 && t.memberIds[0] === m[0]);
      if (solo) solo.count += s.count;
      else shots.push({ memberIds: m, count: s.count });
      continue;
    }
    shots.push({ ...s, memberIds: m });
  }
  return { ...x, memberIds: ids, chekiShots: shots };
}
/** 撮影した枚数を変えたとき（1人だけなら、その人の枚数も） */
export function withTotal(x: NewRecord, n: number): NewRecord {
  if (x.memberIds.length === 1) return withMembers({ ...x, chekiCount: n }, x.memberIds);
  return { ...x, chekiCount: n };
}
/** 保存する形（同じ顔ぶれの行をまとめ、0枚の行を除く） */
export function finalShots(x: NewRecord): ChekiShot[] {
  if (x.memberIds.length === 1) return x.chekiCount > 0 ? [{ memberIds: [x.memberIds[0]!], count: x.chekiCount }] : [];
  const keep = new Set(x.memberIds);
  return normalizeShots(x.chekiShots.map((s) => ({ ...s, memberIds: s.memberIds.filter((id) => keep.has(id)) })));
}
