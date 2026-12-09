import type { GroupStatus } from '../../domain/types';

export function groupStatusLabel(s: GroupStatus): string {
  return s === 'active' ? '活動中' : s === 'hiatus' ? '活動休止中' : '活動終了';
}
