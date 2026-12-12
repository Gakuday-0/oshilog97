import type { ReactNode } from 'react';
import type { Cheki } from '../domain/types';
import { chekiArt } from '../lib/placeholderArt';
import s from './ChekiFrame.module.css';

/**
 * 見本の絵（imageKey が 'placeholder:<id>'）を作る。本物の画像の URL は hooks/useChekiImage で引く。
 * 見本でなければ undefined。
 */
export function placeholderSrc(c: Pick<Cheki, 'imageKey' | 'memberIds' | 'takenOn' | 'kind'>, colorOf: (memberId: string) => string | undefined): string | undefined {
  if (!c.imageKey.startsWith('placeholder:')) return undefined;
  const colors = c.memberIds.map(colorOf).filter((x): x is string => !!x);
  const people = c.kind === 'two_shot' ? 2 : c.kind === 'group' ? Math.max(2, c.memberIds.length) : 1;
  return chekiArt(c.imageKey, colors.length ? colors : ['#888888'], people, c.takenOn);
}

/**
 * チェキの枠（instax mini の比率：カード 54×86mm、画像 46×62mm）。
 * 実物の形をそのまま写す。下の広い余白に日付や一言を書く。
 */
export function ChekiFrame({ src, alt, caption, size = 'md', rotation = 0, filter }: { src: string | undefined; alt: string; caption?: ReactNode; size?: 'sm' | 'md' | 'lg'; rotation?: number; filter?: string }) {
  return (
    <figure className={s.frame} data-size={size}>
      <div className={s.window} data-loading={src ? undefined : ''}>
        {src && <img src={src} alt={alt} loading="lazy" decoding="async" style={{ transform: rotation ? `rotate(${rotation}deg)` : undefined, filter }} />}
      </div>
      <figcaption className={s.caption}>{caption}</figcaption>
    </figure>
  );
}
