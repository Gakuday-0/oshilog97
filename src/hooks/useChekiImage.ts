import { useEffect, useState } from 'react';
import { useRepos } from '../data/RepositoryProvider';
import type { Repositories } from '../data/repositories';
import type { Cheki } from '../domain/types';
import { placeholderSrc } from '../components';

/** 窓口ごとの「キー → 表示用 URL」の覚え（同じ画像を何度も読まない） */
const cache = new WeakMap<Repositories, Map<string, string>>();

type ChekiLike = Pick<Cheki, 'imageKey' | 'thumbKey' | 'memberIds' | 'takenOn' | 'kind'>;

/**
 * チェキの画像の表示用 URL。
 * 保存場所のキー（imageKey）と表示用の URL を分け、URL はここで窓口から引く。
 * variant='thumb' は一覧用の小さい画像（無ければ元の画像）。見本の絵はその場で作る。
 */
export function useChekiImage(c: ChekiLike | undefined, colorOf: (memberId: string) => string | undefined, variant: 'thumb' | 'full' = 'full'): string | undefined {
  const repos = useRepos();
  const key = c ? (variant === 'thumb' ? (c.thumbKey ?? c.imageKey) : c.imageKey) : undefined;
  const placeholder = c ? placeholderSrc(c, colorOf) : undefined;
  const memo = cache.get(repos) ?? new Map<string, string>();
  if (!cache.has(repos)) cache.set(repos, memo);
  const [url, setUrl] = useState<string | undefined>(() => (key ? memo.get(key) : undefined));
  useEffect(() => {
    if (!key || placeholder) return;
    const hit = memo.get(key);
    if (hit) {
      setUrl(hit);
      return;
    }
    let alive = true;
    setUrl(undefined);
    repos.cheki.imageUrl(key).then((u) => {
      if (!u) return;
      memo.set(key, u);
      if (alive) setUrl(u);
    });
    return () => {
      alive = false;
    };
  }, [key, placeholder, repos, memo]);
  return placeholder ?? url;
}
