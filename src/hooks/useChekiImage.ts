import { useCallback, useEffect, useState } from 'react';
import { useRepos } from '../data/RepositoryProvider';
import type { Repositories } from '../data/repositories';
import type { Cheki } from '../domain/types';
import { placeholderSrc } from '../components';

/**
 * 窓口ごとの「キー → 表示用 URL」の覚え（同じ画像を何度も読まない）。
 * 期限のある URL（Supabase の署名つき URL）は、期限の少し前に引き直す。
 * 引き直しに失敗したら 2秒から倍々に最長1分待って、もう一度引く。画面に戻ったとき（visibilitychange）にも期限を確かめる。
 * ログインし直した・記録を消したときは clearChekiImageCache() で覚えを捨てる（前の人の URL を使わない）。
 */
interface CachedUrl {
  url: string;
  expiresAt?: number;
}
let cache = new WeakMap<Repositories, Map<string, CachedUrl>>();
/** 覚えた URL をすべて捨てる（アカウントの切り替え・記録をすべて消したとき） */
export function clearChekiImageCache(): void {
  cache = new WeakMap();
}
/** 期限のこの時間前から古いとみなす */
const EXPIRY_MARGIN_MS = 60 * 1000;
const RETRY_FIRST_MS = 2000;
const RETRY_MAX_MS = 60 * 1000;
const usable = (c: CachedUrl | undefined, now = Date.now()) => !!c && (c.expiresAt === undefined || now < c.expiresAt - EXPIRY_MARGIN_MS);
async function fetchUrl(repos: Repositories, key: string): Promise<CachedUrl | undefined> {
  if (repos.cheki.imageUrlWithExpiry) return repos.cheki.imageUrlWithExpiry(key);
  const url = await repos.cheki.imageUrl(key);
  return url ? { url } : undefined;
}

type ChekiLike = Pick<Cheki, 'imageKey' | 'thumbKey' | 'memberIds' | 'takenOn' | 'kind'>;

export interface ChekiImageState {
  /** 表示用の URL（読み込み中・失敗のときは無い） */
  src: string | undefined;
  /** 引けなかった（自動で引き直しを続けている）。画面で知らせ、retry ですぐ引き直せる */
  failed: boolean;
  retry: () => void;
}

/**
 * チェキの画像の表示用 URL と読み込みの状態。
 * 保存場所のキー（imageKey）と表示用の URL を分け、URL はここで窓口から引く。
 * variant='thumb' は一覧用の小さい画像（無ければ元の画像）。見本の絵はその場で作る。
 */
export function useChekiImageState(c: ChekiLike | undefined, colorOf: (memberId: string) => string | undefined, variant: 'thumb' | 'full' = 'full'): ChekiImageState {
  const repos = useRepos();
  const key = c ? (variant === 'thumb' ? (c.thumbKey ?? c.imageKey) : c.imageKey) : undefined;
  const placeholder = c ? placeholderSrc(c, colorOf) : undefined;
  const memo = cache.get(repos) ?? new Map<string, CachedUrl>();
  if (!cache.has(repos)) cache.set(repos, memo);
  const [url, setUrl] = useState<string | undefined>(() => {
    const c = key ? memo.get(key) : undefined;
    return usable(c) ? c!.url : undefined;
  });
  const [failed, setFailed] = useState(false);
  const [nonce, setNonce] = useState(0);
  const retry = useCallback(() => setNonce((n) => n + 1), []);
  useEffect(() => {
    if (!key || placeholder) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let wait = RETRY_FIRST_MS;
    const later = (fn: () => void, ms: number) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(fn, Math.max(1000, ms));
    };
    const scheduleRefresh = (c: CachedUrl) => {
      // 期限があれば、期限の前に引き直す（開いたままの画面でも切れない）
      if (c.expiresAt !== undefined) later(load, c.expiresAt - EXPIRY_MARGIN_MS - Date.now());
    };
    const fail = () => {
      if (!alive) return;
      setFailed(true);
      later(load, wait);
      wait = Math.min(RETRY_MAX_MS, wait * 2);
    };
    function load() {
      fetchUrl(repos, key!)
        .then((c) => {
          if (!alive) return;
          if (!c) return fail();
          memo.set(key!, c);
          wait = RETRY_FIRST_MS;
          setFailed(false);
          setUrl(c.url);
          scheduleRefresh(c);
        })
        .catch(fail);
    }
    const hit = memo.get(key);
    if (usable(hit)) {
      setUrl(hit!.url);
      setFailed(false);
      scheduleRefresh(hit!);
    } else {
      if (hit) memo.delete(key);
      setUrl(undefined);
      load();
    }
    // 画面に戻ったとき：期限が近い・切れていたら、すぐ引き直す（眠っているあいだはタイマーが遅れるため）
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (!usable(memo.get(key))) {
        memo.delete(key);
        load();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [key, placeholder, repos, memo, nonce]);
  return { src: placeholder ?? url, failed: !placeholder && failed && !url, retry };
}

/** チェキの画像の表示用 URL（読み込みの状態がいらないとき） */
export function useChekiImage(c: ChekiLike | undefined, colorOf: (memberId: string) => string | undefined, variant: 'thumb' | 'full' = 'full'): string | undefined {
  return useChekiImageState(c, colorOf, variant).src;
}
