import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Repositories } from './repositories';

interface Ctx {
  repos: Repositories;
  /** 書き込みのあとに呼ぶと、画面の読み込みがやり直される */
  invalidate: () => void;
  version: number;
}
const RepoContext = createContext<Ctx | null>(null);

export function RepositoryProvider({ repos, children }: { repos: Repositories; children: ReactNode }) {
  const [version, setVersion] = useState(0);
  const invalidate = useCallback(() => setVersion((v) => v + 1), []);
  const value = useMemo(() => ({ repos, invalidate, version }), [repos, invalidate, version]);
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
export function useInvalidate(): () => void {
  return useCtx().invalidate;
}

export interface QueryState<T> {
  data: T | undefined;
  loading: boolean;
  error: Error | undefined;
}

/**
 * リポジトリから読む。deps が変わったとき・invalidate() のあとに読み直す。
 * 前のデータは読み直しの間も残す（画面がちらつかないように）。
 */
export function useQuery<T>(fn: (r: Repositories) => Promise<T>, deps: unknown[] = []): QueryState<T> {
  const { repos, version } = useCtx();
  const [state, setState] = useState<QueryState<T>>({ data: undefined, loading: true, error: undefined });
  const fnRef = useRef(fn);
  fnRef.current = fn;
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true }));
    fnRef
      .current(repos)
      .then((data) => alive && setState({ data, loading: false, error: undefined }))
      .catch((error: unknown) =>
        alive && setState({ data: undefined, loading: false, error: error instanceof Error ? error : new Error(String(error)) }),
      );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repos, version, ...deps]);
  return state;
}

/** 書き込み。終わったら invalidate() する */
export function useMutation<A extends unknown[], R>(fn: (r: Repositories, ...args: A) => Promise<R>) {
  const { repos, invalidate } = useCtx();
  const [pending, setPending] = useState(false);
  const run = useCallback(
    async (...args: A): Promise<R> => {
      setPending(true);
      try {
        const r = await fn(repos, ...args);
        invalidate();
        return r;
      } finally {
        setPending(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [repos, invalidate],
  );
  return { run, pending };
}
