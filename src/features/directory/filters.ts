import type { DirectoryKind } from '../../data/repositories';

/**
 * 名鑑の検索条件の覚え（この端末のこのタブを閉じるまで）。
 * - 種類（グループ・メンバー・事務所・ライブハウス）ごとに検索語と五十音の行を覚える。
 *   切り替えると、その種類で前に入れた条件に戻る（別の種類の検索語で0件にならないように）。
 * - 「もっと見る」で広げた件数も覚える（詳細から戻ったとき、続きから見られるように）。
 */
const FILTERS_KEY = 'oshilog97:directory:filters';
const SHOWN_KEY = 'oshilog97:directory:shown';

export interface KindFilter {
  q: string;
  row: string;
}
type Memory = Partial<Record<DirectoryKind, KindFilter>>;

function read<T>(key: string): T | undefined {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch {
    return undefined;
  }
}
function write(key: string, v: unknown) {
  try {
    sessionStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* 覚えられなくても検索はできる */
  }
}

export function loadKindFilter(kind: DirectoryKind): KindFilter {
  return read<Memory>(FILTERS_KEY)?.[kind] ?? { q: '', row: '' };
}
export function saveKindFilter(kind: DirectoryKind, f: KindFilter) {
  const m = read<Memory>(FILTERS_KEY) ?? {};
  const cur = m[kind];
  if (cur && cur.q === f.q && cur.row === f.row) return;
  write(FILTERS_KEY, { ...m, [kind]: f });
}

/** 「もっと見る」で広げた件数（同じ条件のときだけ使う） */
export function loadShown(key: string, fallback: number): number {
  const v = read<{ key: string; n: number }>(SHOWN_KEY);
  return v && v.key === key && v.n > fallback ? v.n : fallback;
}
export function saveShown(key: string, n: number) {
  write(SHOWN_KEY, { key, n });
}

/** 五十音の行の名前（索引のボタン・絞り込み中の表示） */
export function rowLabel(row: string): string {
  if (row === 'A–Z') return '英字（A–Z）';
  if (row === '他') return 'その他';
  return `${row}行`;
}
