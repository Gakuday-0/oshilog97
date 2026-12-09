import { readableOn } from '../design/themes';
import s from './Monogram.module.css';

type Size = 'sm' | 'md' | 'lg' | 'xl';

/** 名前の頭文字を「下の名前」から1字取る（姓と名の間に空白がある場合） */
export function initialOf(name: string): string {
  const parts = name.trim().split(/\s+/);
  const base = parts.length > 1 ? parts[parts.length - 1]! : parts[0]!;
  return [...base][0] ?? '?';
}

/**
 * 写真の代わりの印。メンバーカラーの四角に頭文字。
 * 実在の人物の写真は使わない方針（プロトタイプ）。将来は運営から許諾を得た画像に差し替える。
 */
export function Monogram({ name, color, size = 'md', shape = 'square', label }: { name: string; color: string; size?: Size; shape?: 'square' | 'wide'; label?: string }) {
  return (
    <span
      className={s.mono}
      data-size={size}
      data-shape={shape}
      style={{ background: color, color: readableOn(color) }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {initialOf(name)}
    </span>
  );
}

/** グループの印（黒地に白で名前の頭2字） */
export function GroupMark({ name, size = 'md' }: { name: string; size?: Size }) {
  const chars = [...name.replace(/[\s。、・]/g, '')].slice(0, 2).join('');
  return (
    <span className={s.group} data-size={size} aria-hidden>
      {chars}
    </span>
  );
}

/** メンバーカラーの小さな四角 */
export function Swatch({ color, label, size = 10 }: { color: string; label?: string; size?: number }) {
  return (
    <span
      className={s.swatch}
      style={{ background: color, width: size, height: size }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
}
