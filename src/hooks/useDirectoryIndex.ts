import { useMemo, useSyncExternalStore } from 'react';
import { useDirectoryCache } from '../data/RepositoryProvider';
import type { DirectoryBatch } from '../data/repositories';
import type { Agency, Group, Member, Venue } from '../domain/types';

export interface DirectoryIndex {
  /** いま頼んだものを引き終えているか（引いている途中なら false） */
  ready: boolean;
  group: (id: string | undefined) => Group | undefined;
  member: (id: string | undefined) => Member | undefined;
  venue: (id: string | undefined) => Venue | undefined;
  agency: (id: string | undefined) => Agency | undefined;
  /** メンバーカラー（チェキの仮の絵などに使う） */
  colorOf: (memberId: string) => string | undefined;
  /** 一覧で読んだものを入れておく（同じものを引き直さない） */
  prime: (batch: Partial<DirectoryBatch>) => void;
}

/**
 * 名鑑の ID → 名前・色の引き当て。
 * 名鑑の全件は読まない。表示に要る ID だけを、共有キャッシュから引く（無ければまとめて引きに行く）。
 * 一覧（選ぶ画面など）が要るときは、検索の窓口（listGroups・listMembers）を使う。
 */
export function useDirectoryIndex(): DirectoryIndex {
  const cache = useDirectoryCache();
  const version = useSyncExternalStore(cache.subscribe, cache.getVersion, cache.getVersion);
  return useMemo(
    () => ({
      ready: !cache.busy,
      group: (id) => cache.get('groups', id),
      member: (id) => cache.get('members', id),
      venue: (id) => cache.get('venues', id),
      agency: (id) => cache.get('agencies', id),
      colorOf: (id) => cache.get('members', id)?.color.hex,
      prime: (b) => cache.prime(b),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cache, version],
  );
}
