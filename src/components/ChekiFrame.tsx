import type { ReactNode } from 'react';
import type { Cheki } from '../domain/types';
import { chekiArt } from '../lib/placeholderArt';
import s from './ChekiFrame.module.css';

/** チェキの画像の場所（仮データの絵は 'placeholder:<id>'） */
export function chekiSrc(c: Pick<Cheki, 'id' | 'image' | 'memberIds' | 'takenOn' | 'kind'>, colorOf: (memberId: string) => string | undefined): string {
  if (!c.image.startsWith('placeholder:')) return c.image;
  const colors = c.memberIds.map(colorOf).filter((x): x is string => !!x);
  const people = c.kind === 'two_shot' ? 2 : c.kind === 'group' ? Math.max(2, c.memberIds.length) : 1;
  return chekiArt(c.image, colors.length ? colors : ['#888888'], people, c.takenOn);
}

/**
 * チェキの枠（instax mini の比率：カード 54×86mm、画像 46×62mm）。
 * 実物の形をそのまま写す。下の広い余白に日付や一言を書く。
 */
export function ChekiFrame({ src, alt, caption, size = 'md', rotation = 0, filter }: { src: string; alt: string; caption?: ReactNode; size?: 'sm' | 'md' | 'lg'; rotation?: number; filter?: string }) {
  return (
    <figure className={s.frame} data-size={size}>
      <div className={s.window}>
        <img src={src} alt={alt} loading="lazy" decoding="async" style={{ transform: rotation ? `rotate(${rotation}deg)` : undefined, filter }} />
      </div>
      <figcaption className={s.caption}>{caption}</figcaption>
    </figure>
  );
}
