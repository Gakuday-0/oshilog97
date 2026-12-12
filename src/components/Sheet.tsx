import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';
import s from './Sheet.module.css';

/** 下から出る小さな画面（選択・確認）。Esc と背景で閉じる */
/** 開いているシート（上に開いたものほど後ろ）。端末の戻るボタンで、いちばん上のものを閉じる */
const openSheets: { close: () => void }[] = [];
/** いちばん上のシートを閉じる。開いていなければ false */
export function closeTopSheet(): boolean {
  const top = openSheets[openSheets.length - 1];
  if (!top) return false;
  top.close();
  return true;
}

export function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  // onClose が描くたびに変わっても、開いている間にフォーカスを取り直さない
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const me = { close: () => closeRef.current() };
    openSheets.push(me);
    const unregister = () => {
      const i = openSheets.indexOf(me);
      if (i >= 0) openSheets.splice(i, 1);
    };
    const prev = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      unregister();
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      prev?.focus?.();
    };
  }, [open]);
  if (!open) return null;
  return createPortal(
    <div className={s.layer}>
      <div className={s.backdrop} onClick={onClose} aria-hidden />
      <div className={s.panel} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={panel}>
        <div className={s.head}>
          <h2 className={s.title}>{title}</h2>
          <button type="button" className={s.close} onClick={onClose} aria-label="閉じる">
            <Icon name="close" />
          </button>
        </div>
        <div className={s.body}>{children}</div>
      </div>
    </div>,
    document.body,
  );
}
