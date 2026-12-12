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

const ROLE_ORDER: Record<Affiliation['role'], number> = { member: 0, concurrent: 1, trainee: 2 };

/**
 * ある日の所属（兼任なら全部）。並びは「正規 → 兼任 → 研究生」、同じなら始まりが早い順。
 * 期間がわからない所属（from・to が無い）は、いつでも当てはまるとみなす。
 */
export function groupsOn(m: Member, date: ISODate): ID[] {
  const hits = m.affiliations
    .filter((a) => (!a.from || a.from <= date) && (!a.to || date <= a.to))
    .sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || (a.from ?? '').localeCompare(b.from ?? ''));
  return [...new Set(hits.map((a) => a.groupId))];
}

/**
 * ある日の代表の所属（記録の日付から当時のグループを引く）。兼任のときは正規の所属を先に。
 * prefer に入っているグループ（参戦記録の出演グループなど）があれば、それを選ぶ。わからなければ代表の所属。
 */
export function groupOn(m: Member, date: ISODate, prefer: ID[] = []): ID {
  const on = groupsOn(m, date);
  return on.find((g) => prefer.includes(g)) ?? on[0] ?? m.groupId;
}

/** ある日の活動名（改名の前なら前の名前）。formerNames の until はその名前を使った最後の日 */
export function nameOn(m: Member, date: ISODate): string {
  const older = [...(m.formerNames ?? [])].filter((f) => f.until && date <= f.until).sort((a, b) => (a.until ?? '').localeCompare(b.until ?? ''));
  return older[0]?.name ?? m.name;
}

/** そのグループでの所属の終わり方（卒業・移籍）。まだ所属していれば undefined */
export function affiliationEnd(m: Member, groupId: ID): Affiliation | undefined {
  if (isCurrentMemberOf(m, groupId)) return undefined;
  return [...m.affiliations].reverse().find((a) => a.groupId === groupId && a.to);
}

/**
 * チェキに写った人の、撮った日のグループ。
 * チェキに覚えてある所属（memberGroups：兼任の人が選んだもの）があればそれ。なければ撮った日の所属から（兼任なら、チェキのグループを先に）。
 * 撮った日の所属が名鑑からわからない（加入の前・所属の記録がない時期）ときは ''：いまのグループを当時のものとして出さない。
 */
export function chekiMemberGroup(m: Member, c: { takenOn: ISODate; groupId?: ID; memberGroups?: Record<ID, ID> }): ID {
  const saved = c.memberGroups?.[m.id];
  if (saved) return saved;
  const on = groupsOn(m, c.takenOn);
  return on.find((g) => g === c.groupId) ?? on[0] ?? '';
}
