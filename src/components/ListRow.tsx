import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from './Icon';
import s from './ListRow.module.css';

interface Props {
  title: ReactNode;
  /** 名前の上の小さな文字（所属・分類など） */
  overline?: ReactNode;
  /** 名前の下の補足 */
  meta?: ReactNode;
  leading?: ReactNode;
  /** 右端（数値・日付など）。to/onClick があるときは右向きの矢印も出す */
  trailing?: ReactNode;
  to?: string;
  onClick?: () => void;
  /** 名前を大きくする */
  strong?: boolean;
  /** 長い名前を1行で切らずに折り返す */
  wrap?: boolean;
}

/** 一覧の1行。区切りは下の細い線だけ */
export function ListRow({ title, overline, meta, leading, trailing, to, onClick, strong, wrap }: Props) {
  const content = (
    <>
      {leading && <span className={s.leading}>{leading}</span>}
      <span className={s.text}>
        {overline && <span className={s.overline}>{overline}</span>}
        <span className={s.title} data-strong={strong ? '' : undefined} data-wrap={wrap ? '' : undefined}>
          {title}
        </span>
        {meta && <span className={s.meta}>{meta}</span>}
      </span>
      {trailing && <span className={s.trailing}>{trailing}</span>}
      {(to || onClick) && (
        <span className={s.chevron}>
          <Icon name="chevron" size={18} />
        </span>
      )}
    </>
  );
  if (to)
    return (
      <li className={s.item}>
        <Link to={to} className={s.row}>
          {content}
        </Link>
      </li>
    );
  if (onClick)
    return (
      <li className={s.item}>
        <button type="button" className={s.row} onClick={onClick}>
          {content}
        </button>
      </li>
    );
  return (
    <li className={s.item}>
      <div className={s.row}>{content}</div>
    </li>
  );
}

export function List({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <ul className={s.list} aria-label={label}>
      {children}
    </ul>
  );
}

/** 一覧の中の小見出し（五十音の行・月など） */
export function ListHeading({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <li className={s.heading} id={id} role="presentation">
      {children}
    </li>
  );
}
