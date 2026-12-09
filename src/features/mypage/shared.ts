/** マイページの中だけで使う小さな道具 */
import type { DirectoryBatch, Repositories } from '../../data/repositories';
import { ACCENTS, findAccent, type AccentId } from '../../design/themes';
import { daysBetween } from '../../domain/date';
import { memberGroupIds } from '../../domain/member';
import type { AppSettings, Group, ID, ISODate, Member, OshiEntry, OshiLevel } from '../../domain/types';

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

/** 推しの並び：最推し → 推し → 気になる（同じ段階ならメンバーが先） */
const LEVEL_ORDER: Record<OshiLevel, number> = { main: 0, oshi: 1, interested: 2 };
export function sortOshi(list: OshiEntry[]): OshiEntry[] {
  return [...list].sort(
    (a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] || (a.targetType === b.targetType ? 0 : a.targetType === 'member' ? -1 : 1),
  );
}

/** 推し登録と、その相手（メンバー・グループ・メンバーの所属グループ） */
export interface OshiTargets {
  oshi: OshiEntry[];
  members: Map<ID, Member>;
  groups: Map<ID, Group>;
}

/**
 * 推し登録と、その相手をまとめて引く（名鑑の全件は読まない）。
 * prime を渡すと、名鑑の引き当て（useDirectoryIndex）にも入れる。
 */
export async function loadOshiTargets(r: Repositories, prime?: (b: Partial<DirectoryBatch>) => void): Promise<OshiTargets> {
  const oshi = sortOshi(await r.oshi.list());
  const memberIds = oshi.filter((o) => o.targetType === 'member').map((o) => o.targetId);
  const groupIds = oshi.filter((o) => o.targetType === 'group').map((o) => o.targetId);
  if (memberIds.length === 0 && groupIds.length === 0) return { oshi, members: new Map(), groups: new Map() };
  const first = await r.directory.getMany({ memberIds, groupIds });
  const known = new Set(first.groups.map((g) => g.id));
  const more = [...new Set(first.members.flatMap((m) => memberGroupIds(m)))].filter((id) => !known.has(id));
  const second = more.length ? await r.directory.getMany({ groupIds: more }) : undefined;
  const groups = [...first.groups, ...(second?.groups ?? [])];
  prime?.({ members: first.members, groups });
  return { oshi, members: new Map(first.members.map((m) => [m.id, m])), groups: new Map(groups.map((g) => [g.id, g])) };
}
