import type { ReactNode } from 'react';
import { ChekiFrame, chekiSrc } from '../../components';
import type { Cheki } from '../../domain/types';
import { filterCss } from './imageTools';
import s from './cheki.module.css';

/** チェキ1枚の表示（仮データの絵・編集の当て直しをまとめて扱う） */
export function ChekiView({ cheki, colorOf, size = 'md', caption, alt }: { cheki: Cheki; colorOf: (id: string) => string | undefined; size?: 'sm' | 'md' | 'lg'; caption?: ReactNode; alt: string }) {
  const e = cheki.edit;
  return <ChekiFrame src={chekiSrc(cheki, colorOf)} alt={alt} size={size} caption={caption} rotation={e?.rotation || 0} filter={e ? filterCss(e) : undefined} />;
}

/** 新しいチェキの流れの何番目か */
export function Steps({ current }: { current: 1 | 2 | 3 }) {
  const steps = ['取り込み', '編集', '情報'];
  return (
    <ol className={s.steps} aria-label={`${steps.length}つの手順のうち${current}番目`}>
      {steps.map((label, i) => (
        <li key={label} aria-current={i + 1 === current ? 'step' : undefined} data-done={i + 1 < current ? '' : undefined}>
          <span className="num">{i + 1}</span>
          {label}
        </li>
      ))}
    </ol>
  );
}

export function Pad({ children }: { children: ReactNode }) {
  return <div className={s.pad}>{children}</div>;
}
