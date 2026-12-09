import type { ReactNode } from 'react';
import { ChekiFrame } from '../../components';
import type { Cheki, ChekiEdit } from '../../domain/types';
import { useChekiImageState } from '../../hooks/useChekiImage';
import { Button } from '../../components';
import { filterCss } from './imageTools';
import s from './cheki.module.css';

/**
 * 保存したチェキ1枚の表示。
 * 画像は保存場所のキー（imageKey）を直接使わず、useChekiImage で表示用の URL を引く。
 * 小さい表示（sm）は一覧用の小さい画像を使う。
 */
export function ChekiView({ cheki, colorOf, size = 'md', caption, alt }: { cheki: Cheki; colorOf: (id: string) => string | undefined; size?: 'sm' | 'md' | 'lg'; caption?: ReactNode; alt: string }) {
  const img = useChekiImageState(cheki, colorOf, size === 'sm' ? 'thumb' : 'full');
  return (
    <>
      <EditedFrame src={img.src} edit={cheki.edit} size={size} caption={caption} alt={alt} />
      {img.failed && size !== 'sm' && (
        <p className={s.imageFailed} role="status">
          画像を読み込めませんでした。
          <Button variant="text" size="sm" icon="rotate" onClick={img.retry}>
            もう一度
          </Button>
        </p>
      )}
    </>
  );
}

/** まだ保存していない画像（追加の流れの途中）の表示 */
export function EditedFrame({ src, edit, size = 'md', caption, alt }: { src: string | undefined; edit?: ChekiEdit; size?: 'sm' | 'md' | 'lg'; caption?: ReactNode; alt: string }) {
  return <ChekiFrame src={src} alt={alt} size={size} caption={caption} rotation={edit?.rotation || 0} filter={edit ? filterCss(edit) : undefined} />;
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

/** 数の多い言い方を、意味がはっきりする言葉にそろえる（#47） */
export const COUNT_LABEL = {
  /** アルバムに画像を入れた数 */
  album: 'アルバム登録枚数',
  /** 実際に撮った数（参戦記録のチェキ枚数がもと） */
  taken: '撮影した枚数',
} as const;
