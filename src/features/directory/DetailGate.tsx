import type { ReactNode } from 'react';
import { NotFound, QueryView, Screen } from '../../components';
import type { QueryState } from '../../data/RepositoryProvider';

/** 詳細画面の読み込み結果。どの ID の結果かを持たせ、別の ID の古い結果を出さない */
export interface Detail<T> {
  id: string;
  /** 見つからなければ null */
  value: T | null;
}

/**
 * 詳細画面の入口：読み込み中・読み込みの失敗・見つからないを出し分ける。
 * 失敗を「見つかりません」と同じ見た目にしない（もう一度読むボタンつき）。
 */
export function DetailGate<T>({ id, title, what, state, children }: { id: string; title: string; what: string; state: QueryState<Detail<T>>; children: (value: T) => ReactNode }) {
  const hit = state.data && state.data.id === id ? state.data : undefined;
  if (hit?.value) return <>{children(hit.value)}</>;
  return (
    <Screen title={title} back>
      <QueryView state={{ ...state, data: hit }} what={what} isEmpty={(d) => !d.value} empty={<NotFound what={what} />}>
        {() => null}
      </QueryView>
    </Screen>
  );
}

/** 2023.04（年月だけ） */
export function ym(iso: string | undefined): string {
  return iso ? iso.slice(0, 7).replace('-', '.') : '—';
}
