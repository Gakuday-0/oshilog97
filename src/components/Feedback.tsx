import type { ReactNode } from 'react';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import s from './Feedback.module.css';

/** 何もないとき */
export function EmptyState({ title, body, action, icon = 'info' }: { title: string; body?: ReactNode; action?: ReactNode; icon?: IconName }) {
  return (
    <div className={s.empty}>
      <span className={s.emptyIcon}>
        <Icon name={icon} size={28} />
      </span>
      <p className={s.emptyTitle}>{title}</p>
      {body && <p className={s.emptyBody}>{body}</p>}
      {action && <div className={s.emptyAction}>{action}</div>}
    </div>
  );
}

/** 小さな札（仮データ・未実装・活動休止など） */
export function Badge({ children, tone = 'outline' }: { children: ReactNode; tone?: 'outline' | 'solid' | 'accent' | 'muted' }) {
  return (
    <span className={s.badge} data-tone={tone}>
      {children}
    </span>
  );
}

/**
 * 未実装の機能・プロトタイプの制限を、その場で正直に知らせる枠。
 * 「動いているように見せない」ための共通部品。
 */
export function Notice({ title, children, kind = 'unimplemented' }: { title: string; children?: ReactNode; kind?: 'unimplemented' | 'info' }) {
  return (
    <aside className={s.notice} data-kind={kind}>
      <p className={s.noticeTitle}>
        {kind === 'unimplemented' && <Badge tone="solid">準備中</Badge>}
        {title}
      </p>
      {children && <div className={s.noticeBody}>{children}</div>}
    </aside>
  );
}

export function Loading() {
  return (
    <p className={s.loading} role="status">
      読み込み中…
    </p>
  );
}

export function NotFound({ what }: { what: string }) {
  return <EmptyState title={`${what}が見つかりません`} body="削除されたか、URLがまちがっている可能性があります。" />;
}

/** 読み込みに失敗したとき（空の表示と区別する）。もう一度読むボタンつき */
export function ErrorState({ what = 'データ', error, onRetry }: { what?: string; error?: Error; onRetry?: () => void }) {
  return (
    <EmptyState
      icon="info"
      title={`${what}を読み込めませんでした`}
      body={
        <>
          通信の状態を確かめて、もう一度お試しください。
          {error?.message ? <span className={s.errorDetail}>（{error.message}）</span> : null}
        </>
      }
      action={
        onRetry ? (
          <Button variant="secondary" icon="rotate" onClick={onRetry}>
            もう一度読み込む
          </Button>
        ) : undefined
      }
    />
  );
}

/**
 * 読み込み中・失敗・空・中身を出し分ける共通の部品。
 * 失敗と「0件」を同じ見た目にしない。
 */
export function QueryView<T>({
  state,
  what,
  isEmpty,
  empty,
  children,
}: {
  state: { data: T | undefined; loading: boolean; error: Error | undefined; reload?: () => void };
  what?: string;
  isEmpty?: (d: T) => boolean;
  empty?: ReactNode;
  children: (data: T) => ReactNode;
}) {
  if (state.data === undefined) {
    if (state.error) return <ErrorState what={what} error={state.error} onRetry={state.reload} />;
    return <Loading />;
  }
  // 前に読んだ中身はあるが、読み直しに失敗した：中身は出したまま、上に知らせる
  const stale = state.error ? <StaleNotice what={what} error={state.error} onRetry={state.reload} /> : null;
  if (isEmpty?.(state.data))
    return (
      <>
        {stale}
        {empty ?? null}
      </>
    );
  return (
    <>
      {stale}
      {children(state.data)}
    </>
  );
}

/** 読み直しに失敗したときの知らせ（前に読んだ中身は出したまま） */
export function StaleNotice({ what = 'データ', error, onRetry }: { what?: string; error?: Error; onRetry?: () => void }) {
  return (
    <div className={s.stale} role="alert">
      <p className={s.staleText}>
        {what}を新しく読み込めませんでした。前に読んだ内容を出しています。
        {error?.message ? <span className={s.errorDetail}>（{error.message}）</span> : null}
      </p>
      {onRetry && (
        <Button variant="text" size="sm" icon="rotate" onClick={onRetry}>
          もう一度読み込む
        </Button>
      )}
    </div>
  );
}
