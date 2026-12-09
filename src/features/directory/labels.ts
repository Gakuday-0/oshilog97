import type { Affiliation, AffiliationRole, GroupStatus } from '../../domain/types';

export function groupStatusLabel(s: GroupStatus): string {
  return s === 'active' ? '活動中' : s === 'hiatus' ? '活動休止中' : '活動終了';
}

/** 所属の形（正規メンバーは書かない） */
export function roleLabel(r: AffiliationRole): string | undefined {
  return r === 'concurrent' ? '兼任' : r === 'trainee' ? '研究生' : undefined;
}

/** 所属の終わり方 */
export function endReasonLabel(r: Affiliation['endReason']): string {
  return r === 'graduated' ? '卒業' : r === 'transferred' ? '移籍' : r === 'disbanded' ? 'グループの活動終了' : '所属終了';
}
