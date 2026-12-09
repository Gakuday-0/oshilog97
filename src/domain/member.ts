import type { Affiliation, ID, ISODate, Member } from './types';

/** いま続いている所属（兼任なら複数） */
export function currentAffiliations(m: Member): Affiliation[] {
  return m.affiliations.filter((a) => !a.to);
}

/** これまでに所属したことのあるグループ（いまの所属が先） */
export function memberGroupIds(m: Member): ID[] {
  const ids = [...currentAffiliations(m), ...m.affiliations.filter((a) => a.to)].map((a) => a.groupId);
  return [...new Set(ids.length ? ids : [m.groupId])];
}

/** いまそのグループに所属しているか */
export function isCurrentMemberOf(m: Member, groupId: ID): boolean {
  return currentAffiliations(m).some((a) => a.groupId === groupId);
}

/** そのグループに所属したことがあるか（卒業・移籍も含む） */
export function wasMemberOf(m: Member, groupId: ID): boolean {
  return m.affiliations.some((a) => a.groupId === groupId) || m.groupId === groupId;
}

/** ある日の所属（記録の日付から当時のグループを引く）。わからなければ代表の所属 */
export function groupOn(m: Member, date: ISODate): ID {
  const hit = m.affiliations.find((a) => (!a.from || a.from <= date) && (!a.to || date <= a.to));
  return hit?.groupId ?? m.groupId;
}

/** そのグループでの所属の終わり方（卒業・移籍）。まだ所属していれば undefined */
export function affiliationEnd(m: Member, groupId: ID): Affiliation | undefined {
  if (isCurrentMemberOf(m, groupId)) return undefined;
  return [...m.affiliations].reverse().find((a) => a.groupId === groupId && a.to);
}
