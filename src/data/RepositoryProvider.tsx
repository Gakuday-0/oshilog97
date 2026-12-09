import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { Repositories } from './repositories';
import { DirectoryCache } from './directoryCache';

/**
 * 読み込みの「札（タグ）」。書き込みのあと、関係する札の読み込みだけをやり直す。
 * 札を付けない読み込みは、どの書き込みのあとでも読み直す（安全側）。
 */
export type QueryTag = 'directory' | 'content' | 'oshi' | 'cheki' | 'activity' | 'profile' | 'settings' | 'account';
const ALL_TAGS: readonly QueryTag[] = ['directory', 'content', 'oshi', 'cheki', 'activity', 'profile', 'settings', 'account'];

/** 札ごとの版。書き込みで上がる */
class TagVersions {
  private v = new Map<QueryTag, number>(ALL_TAGS.map((t) => [t, 0]));
  private total = 0;
  private listeners = new Set<() => void>();
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  /** tags を省くと、すべての札の合計（どの書き込みでも変わる） */
  snapshot(tags?: readonly QueryTag[]): number {
    if (!tags) return this.total;
    let n = 0;
    for (const t of tags) n += this.v.get(t) ?? 0;
    return n;
  }
  bump(tags?: readonly QueryTag[]) {
    for (const t of tags ?? ALL_TAGS) this.v.set(t, (this.v.get(t) ?? 0) + 1);
    this.total += 1;
    for (const fn of this.listeners) fn();
  }
}

interface Ctx {
  repos: Repositories;
  versions: TagVersions;
  directory: DirectoryCache;
  /** 書き込みのあとに呼ぶと、その札の読み込みがやり直される（省くとすべて） */
  invalidate: (tags?: readonly QueryTag[]) => void;
}
const RepoContext = createContext<Ctx | null>(null);

export function RepositoryProvider({ repos, children }: { repos: Repositories; children: ReactNode }) {
  const value = useMemo<Ctx>(() => {
    const versions = new TagVersions();
    return { repos, versions, directory: new DirectoryCache(repos), invalidate: (tags) => versions.bump(tags) };
  }, [repos]);
  return <RepoContext.Provider value={value}>{children}</RepoContext.Provider>;
}

function useCtx(): Ctx {
  const c = useContext(RepoContext);
  if (!c) throw new Error('RepositoryProvider がありません');
  return c;
}

export function useRepos(): Repositories {
  return useCtx().repos;
}
export function useInvalidate(): (tags?: readonly QueryTag[]) => void {
  return useCtx().invalidate;
}
/** 名鑑の引き当ての共有キャッシュ（hooks/useDirectoryIndex から使う） */
export function useDirectoryCache(): DirectoryCache {
  return useCtx().directory;
}

export interface QueryState<T> {
  data: T | undefined;
  loading: boolean;
  error: Error | undefined;
  /** もう一度読む（通信の失敗のあとなど） */
  reload: () => void;
}

/**
 * リポジトリから読む。deps が変わったとき・関係する札の書き込みのあとに読み直す。
 * 前のデータは読み直しの間も残す（画面がちらつかないように）。
 * tags を付けると、その札の書き込みのときだけ読み直す（付けなければ、どの書き込みでも読み直す）。
 */
export function useQuery<T>(fn: (r: Repositories) => Promise<T>, deps: unknown[] = [], tags?: readonly QueryTag[]): QueryState<T> {
  const { repos, versions } = useCtx();
  const tagKey = tags?.join(',');
  const version = useSyncExternalStore(
    versions.subscribe,
    () => versions.snapshot(tags),
    () => versions.snapshot(tags),
  );
  const [nonce, setNonce] = useState(0);
  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const [state, setState] = useState<Omit<QueryState<T>, 'reload'>>({ data: undefined, loading: true, error: undefined });
  const fnRef = useRef(fn);
  fnRef.current = fn;
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: undefined }));
    fnRef
      .current(repos)
      .then((data) => alive && setState({ data, loading: false, error: undefined }))
      .catch(
        (error: unknown) =>
          alive && setState((s) => ({ data: s.data, loading: false, error: error instanceof Error ? error : new Error(String(error)) })),
      );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repos, version, nonce, tagKey, ...deps]);
  return { ...state, reload };
}

/** 書き込み。終わったら関係する札の読み込みをやり直す（tags を省くとすべて） */
export function useMutation<A extends unknown[], R>(fn: (r: Repositories, ...args: A) => Promise<R>, tags?: readonly QueryTag[]) {
  const { repos, invalidate } = useCtx();
  const [pending, setPending] = useState(false);
  const tagKey = tags?.join(',');
  const run = useCallback(
    async (...args: A): Promise<R> => {
      setPending(true);
      try {
        const r = await fn(repos, ...args);
        invalidate(tags);
        return r;
      } finally {
        setPending(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [repos, invalidate, tagKey],
  );
  return { run, pending };
}
