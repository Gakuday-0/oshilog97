import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import s from './Toast.module.css';

const Ctx = createContext<(msg: string) => void>(() => {});

/** 画面の下に短い知らせを出す（保存した・コピーした など） */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<number>(undefined);
  const show = useCallback((m: string) => {
    setMsg(m);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMsg(null), 2600);
  }, []);
  return (
    <Ctx.Provider value={show}>
      {children}
      <div className={s.region} role="status" aria-live="polite">
        {msg && <div className={s.toast}>{msg}</div>}
      </div>
    </Ctx.Provider>
  );
}
export function useToast(): (msg: string) => void {
  return useContext(Ctx);
}
