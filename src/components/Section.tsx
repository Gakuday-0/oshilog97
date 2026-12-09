import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from './Icon';
import s from './Section.module.css';

interface Props {
  title: string;
  /** 英字の小見出し（NEWS など） */
  label?: string;
  /** 右の「すべて見る」 */
  more?: { to: string; text?: string };
  /** 見出しの下に添える一文 */
  note?: ReactNode;
  /** 本文の左右の余白をなくす（横に流す一覧など） */
  flush?: boolean;
  children: ReactNode;
  id?: string;
}

/** 区切り。上の太い線＋見出し。カードではなく線で区切る */
export function Section({ title, label, more, note, flush, children, id }: Props) {
  const hid = id ? `${id}-h` : undefined;
  return (
    <section className={s.section} aria-labelledby={hid} id={id}>
      <div className={s.head}>
        <h2 className={s.title} id={hid}>
          {title}
          {label && <span className={s.label}>{label}</span>}
        </h2>
        {more && (
          <Link to={more.to} className={s.more}>
            {more.text ?? 'すべて見る'}
            <Icon name="chevron" size={16} />
          </Link>
        )}
      </div>
      {note && <p className={s.note}>{note}</p>}
      <div className={flush ? s.flush : s.body}>{children}</div>
    </section>
  );
}
