import { useEffect, useState } from 'react';
import { useRepos } from '../data/RepositoryProvider';
import type { Repositories } from '../data/repositories';
import type { Cheki } from '../domain/types';
import { placeholderSrc } from '../components';

/**
 * 窓口ごとの「キー → 表示用 URL」の覚え（同じ画像を何度も読まない）。
 * 期限のある URL（Supabase の署名つき URL）は、期限の少し前に引き直す。
 */
interface CachedUrl {
  url: string;
  expiresAt?: number;
}
const cache = new WeakMap<Repositories, Map<string, CachedUrl>>();
/** 期限のこの時間前から古いとみなす */
const EXPIRY_MARGIN_MS = 60 * 1000;
const usable = (c: CachedUrl | undefined, now = Date.now()) => !!c && (c.expiresAt === undefined || now < c.expiresAt - EXPIRY_MARGIN_MS);
async function fetchUrl(repos: Repositories, key: string): Promise<CachedUrl | undefined> {
  if (repos.cheki.imageUrlWithExpiry) return repos.cheki.imageUrlWithExpiry(key);
  const url = await repos.cheki.imageUrl(key);
  return url ? { url } : undefined;
}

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
  const memo = cache.get(repos) ?? new Map<string, CachedUrl>();
  if (!cache.has(repos)) cache.set(repos, memo);
  const [url, setUrl] = useState<string | undefined>(() => {
    const c = key ? memo.get(key) : undefined;
    return usable(c) ? c!.url : undefined;
  });
  useEffect(() => {
    if (!key || placeholder) return;
    const hit = memo.get(key);
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = () => {
      fetchUrl(repos, key)
        .then((c) => {
          if (!c) return;
          memo.set(key, c);
          if (!alive) return;
          setUrl(c.url);
          // 期限があれば、期限の前に引き直す（開いたままの画面でも切れない）
          if (c.expiresAt !== undefined) timer = setTimeout(load, Math.max(1000, c.expiresAt - EXPIRY_MARGIN_MS - Date.now()));
        })
        .catch(() => undefined);
    };
    if (usable(hit)) {
      setUrl(hit!.url);
      if (hit!.expiresAt !== undefined) timer = setTimeout(load, Math.max(1000, hit!.expiresAt - EXPIRY_MARGIN_MS - Date.now()));
    } else {
      if (hit) memo.delete(key);
      setUrl(undefined);
      load();
    }
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [key, placeholder, repos, memo]);
  return placeholder ?? url;
}
