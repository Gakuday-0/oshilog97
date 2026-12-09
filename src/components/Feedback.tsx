import type { ReactNode } from 'react';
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
        {kind === 'unimplemented' && <Badge tone="solid">未実装</Badge>}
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
