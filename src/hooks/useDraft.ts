import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * 入力途中の値を端末に覚えておく（localStorage。7日たったら捨てる）。
 * 誤って画面を離れたり、アプリを閉じたりしても、戻れば続きから入力できる。
 * 保存したら clear() で消す。覚えられない（容量を超えた）ときは saveFailed が true になる。
 */
const PREFIX = 'oshilog97:draft:';
const draftKey = (key: string) => `${PREFIX}${key}`;
/** 下書きを残す日数 */
const TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface Stored<T> {
  v: T;
  savedAt: number;
}

function readStored<T>(storageKey: string): T | undefined {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return undefined;
    const s = JSON.parse(raw) as Stored<T>;
    if (!s || typeof s.savedAt !== 'number' || Date.now() - s.savedAt > TTL_MS) {
      localStorage.removeItem(storageKey);
      return undefined;
    }
    return s.v;
  } catch {
    return undefined;
  }
}

/** 保存していない入力の続きがあるか */
export function hasDraft(key: string): boolean {
  return readStored(draftKey(key)) !== undefined;
}

/** 入力途中の値をすべて消す（「記録をすべて消す」「見本に戻す」のとき） */
export function clearAllDrafts(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(PREFIX) || k?.startsWith('oshilog97:cheki-draft')) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
    // 前の版の下書き（sessionStorage）も消す
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const k = sessionStorage.key(i);
      if (k?.startsWith(PREFIX) || k?.startsWith('oshilog97:cheki-draft')) sessionStorage.removeItem(k);
    }
  } catch {
    /* 何もしない */
  }
}

export function useDraft<T>(key: string, initial: T | undefined) {
  const storageKey = draftKey(key);
  const read = (): T | undefined => readStored<T>(storageKey);
  const [restored] = useState(() => read());
  const [value, setValue] = useState<T | undefined>(() => restored ?? initial);
  const [saveFailed, setSaveFailed] = useState(false);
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
        localStorage.setItem(keyRef.current, JSON.stringify({ v: n, savedAt: Date.now() } satisfies Stored<T>));
        setSaveFailed(false);
      } catch {
        // 覚えられなくても入力は続けられる（画面で「続きを覚えられません」と知らせる）
        setSaveFailed(true);
      }
      return n;
    });
  }, []);
  const clear = useCallback(() => {
    try {
      localStorage.removeItem(keyRef.current);
    } catch {
      /* 何もしない */
    }
  }, []);
  return { value, setValue: update, clear, restored: restored !== undefined, saveFailed };
}
