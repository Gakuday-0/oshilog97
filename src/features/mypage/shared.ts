/** マイページの中だけで使う小さな道具 */
import { ACCENTS, findAccent, type AccentId } from '../../design/themes';
import { daysBetween } from '../../domain/date';
import type { AppSettings, ISODate } from '../../domain/types';

export const APP_VERSION = '0.1.0';
export const APP_STAGE = 'プロトタイプ';

/** 「推し活歴 3年6か月」 */
export function otakuHistory(since: ISODate | undefined, today: ISODate): string | undefined {
  if (!since || since > today) return undefined;
  const days = daysBetween(since, today);
  const months = Math.floor(days / 30.4375);
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (y === 0 && m === 0) return '1か月未満';
  return `${y ? `${y}年` : ''}${m ? `${m}か月` : ''}`;
}

/** いまのテーマの説明（マイページの一覧で使う） */
export function themeSummary(theme: AppSettings['theme']): string {
  const base = theme.base === 'dark' ? 'ダーク' : '標準';
  if (theme.accent === 'mono') return base;
  if (theme.accent === 'oshi') return `${base}・推しカラー`;
  const a = ACCENTS.find((x) => x.id === theme.accent);
  return `${base}・${a?.label ?? theme.accent}`;
}

export function accentLabel(id: AccentId): string {
  if (id === 'oshi') return '推しカラー';
  return findAccent(id).label;
}

/** プロフィールのアイコンの色の候補（アクセントの塗りの色） */
export const AVATAR_COLORS: { value: string; label: string }[] = ACCENTS.map((a) => ({ value: a.fill.light, label: a.label }));
