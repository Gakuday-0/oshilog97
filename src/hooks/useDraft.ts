import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * 入力途中の値を、アプリを開いている間（sessionStorage）だけ覚えておく。
 * 誤って画面を離れたり、アプリが裏で閉じられたりしても、戻れば続きから入力できる。
 * 保存したら clear() で消す。
 */
export function useDraft<T>(key: string, initial: T | undefined) {
  const storageKey = `oshilog97:draft:${key}`;
  const read = (): T | undefined => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as T) : undefined;
    } catch {
      return undefined;
    }
  };
  const [restored] = useState(() => read());
  const [value, setValue] = useState<T | undefined>(() => restored ?? initial);
  const keyRef = useRef(storageKey);
  keyRef.current = storageKey;

  // 初期値（編集のときは読み込んだ記録）が後から来たら入れる。続きがあればそちらを優先
  const hadInitial = useRef(initial !== undefined);
  useEffect(() => {
    if (!hadInitial.current && initial !== undefined) {
      hadInitial.current = true;
      setValue((v) => v ?? read() ?? initial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  const update = useCallback((next: T | ((v: T) => T)) => {
    setValue((v) => {
      const n = typeof next === 'function' ? (next as (v: T) => T)(v as T) : next;
      try {
        sessionStorage.setItem(keyRef.current, JSON.stringify(n));
      } catch {
        /* 覚えられなくても入力は続けられる */
      }
      return n;
    });
  }, []);
  const clear = useCallback(() => {
    try {
      sessionStorage.removeItem(keyRef.current);
    } catch {
      /* 何もしない */
    }
  }, []);
  return { value, setValue: update, clear, restored: restored !== undefined };
}
