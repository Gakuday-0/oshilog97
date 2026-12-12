import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { Repositories } from './repositories';
import { DirectoryCache, FRESH_MS } from './directoryCache';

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
    const directory = new DirectoryCache(repos);
    return {
      repos,
      versions,
      directory,
      invalidate: (tags) => {
        // 名鑑を読み直すときは、共有キャッシュの中身も古いことにする（一覧だけ新しく、名前の引き当ては古い、を防ぐ）
        if (!tags || tags.includes('directory')) directory.invalidate();
        versions.bump(tags);
      },
    };
  }, [repos]);
  // 開いたまま長く離れていた画面に戻ったら、名鑑とお知らせを読み直す（裏で。表示はそのまま）。
  // 引けずに待っている名鑑の中身は、戻ったらすぐ引き直す
  useEffect(() => {
    let hiddenAt: number | undefined;
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        return;
      }
      value.directory.retryFailed();
      if (hiddenAt !== undefined && Date.now() - hiddenAt > FRESH_MS) value.invalidate(['directory', 'content']);
      hiddenAt = undefined;
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [value]);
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
 * - 同じ条件の読み直し（書き込みのあと・もう一度読む）：前のデータを残す（画面がちらつかないように）。
 *   失敗したら data は前のまま、error に失敗を入れる（QueryView が上に知らせを出す）。
 * - 条件（deps）が変わった読み込み：前のデータは捨てる（別の ID の古い中身を新しい画面に出さない）。
 * tags を付けると、その札の書き込みのときだけ読み直す（付けなければ、どの書き込みでも読み直す）。
 * opts.keepPrevious：条件が変わっても前の中身を残す場合（「もっと見る」で件数だけ増えたときなど）。
 *   true ならいつも残す（画面のほうで、中身がいまの条件のものか確かめる）。関数なら、前と今の deps を見て決める。
 */
export interface QueryOptions {
  keepPrevious?: boolean | ((prev: unknown[], next: unknown[]) => boolean);
}
export function useQuery<T>(fn: (r: Repositories) => Promise<T>, deps: unknown[] = [], tags?: readonly QueryTag[], opts?: QueryOptions): QueryState<T> {
  const { repos, versions } = useCtx();
  const tagKey = tags?.join(',');
  const version = useSyncExternalStore(
    versions.subscribe,
    () => versions.snapshot(tags),
    () => versions.snapshot(tags),
  );
  const [nonce, setNonce] = useState(0);
  const reload = useCallback(() => setNonce((n) => n + 1), []);
  // data は、どの条件（deps）で読んだものかと一緒に持つ（条件が変わった描画で、前の条件の中身を出さないため）
  const [state, setState] = useState<Omit<QueryState<T>, 'reload'> & { deps?: unknown[] }>({ data: undefined, loading: true, error: undefined });
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const prevDeps = useRef<unknown[] | undefined>(undefined);
  const keepRef = useRef(opts?.keepPrevious);
  keepRef.current = opts?.keepPrevious;
  useEffect(() => {
    let alive = true;
    const prev = prevDeps.current;
    const keep = keepRef.current;
    const same =
      !!prev &&
      ((prev.length === deps.length && prev.every((d, i) => Object.is(d, deps[i]))) || keep === true || (typeof keep === 'function' && keep(prev, deps)));
    prevDeps.current = deps;
    const at = deps;
    setState((s) => (same ? { ...s, loading: true, error: undefined } : { data: undefined, loading: true, error: undefined }));
    fnRef
      .current(repos)
      .then((data) => alive && setState({ data, loading: false, error: undefined, deps: at }))
      .catch(
        (error: unknown) =>
          alive && setState((s) => ({ data: s.data, deps: s.deps, loading: false, error: error instanceof Error ? error : new Error(String(error)) })),
      );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repos, version, nonce, tagKey, ...deps]);
  // 条件が変わった最初の描画（読み直しの effect が動く前）でも、前の条件の中身は出さない
  const { deps: loadedFor, ...rest } = state;
  if (loadedFor && rest.data !== undefined && !sameDeps(loadedFor, deps)) {
    const keep = opts?.keepPrevious;
    const ok = keep === true || (typeof keep === 'function' && keep(loadedFor, deps));
    if (!ok) return { data: undefined, loading: true, error: undefined, reload };
  }
  return { ...rest, reload };
}
const sameDeps = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((d, i) => Object.is(d, b[i]));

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
