import type { ChekiKind } from '../../domain/types';

export const CHEKI_KINDS: { value: ChekiKind; label: string }[] = [
  { value: 'two_shot', label: '2ショット' },
  { value: 'solo', label: 'ソロ' },
  { value: 'group', label: 'グループ' },
  { value: 'sign_only', label: 'サインのみ' },
  { value: 'other', label: 'その他' },
];
export function kindLabel(k: ChekiKind): string {
  return CHEKI_KINDS.find((x) => x.value === k)?.label ?? k;
}
