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
  /** 下書きのもとにした保存データの版（updatedAt） */
  base?: string;
}

function readStoredFull<T>(storageKey: string): Stored<T> | undefined {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return undefined;
    const s = JSON.parse(raw) as Stored<T>;
    if (!s || typeof s.savedAt !== 'number' || Date.now() - s.savedAt > TTL_MS) {
      localStorage.removeItem(storageKey);
      return undefined;
    }
    return s;
  } catch {
    return undefined;
  }
}
function readStored<T>(storageKey: string): T | undefined {
  return readStoredFull<T>(storageKey)?.v;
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

/**
 * base：編集のもとにした保存データの版（updatedAt。新しく作るときは無し）。
 * 下書きを作ったあとで保存データが変わっていたら conflict が true になる（ほかの画面・端末で変わった）。
 * 画面は「保存した内容を使う（takeSaved）」「この下書きを使う（keepDraft）」を選ばせる。保存のときは base を ifUpdatedAt に渡す。
 * まだ何も入力していない（下書きもない）ときに保存データが変わったら、黙って新しい内容にする。
 */
export function useDraft<T>(key: string, initial: T | undefined, base?: string) {
  const storageKey = draftKey(key);
  const [stored] = useState(() => readStoredFull<T>(storageKey));
  const [restored, setRestored] = useState(stored !== undefined);
  const [value, setValue] = useState<T | undefined>(() => stored?.v ?? initial);
  const [saveFailed, setSaveFailed] = useState(false);
  const keyRef = useRef(storageKey);
  keyRef.current = storageKey;
  /** この下書きがもとにした版 */
  const draftBase = useRef<string | undefined>(stored ? stored.base : base);
  /** 入力したか（下書きを読んだときも「入力した」とみなす） */
  const touched = useRef(stored !== undefined);
  const [, rerender] = useState(0);

  const write = (n: T) => {
    try {
      localStorage.setItem(keyRef.current, JSON.stringify({ v: n, savedAt: Date.now(), base: draftBase.current } satisfies Stored<T>));
      setSaveFailed(false);
    } catch {
      // 覚えられなくても入力は続けられる（画面で「続きを覚えられません」と知らせる）
      setSaveFailed(true);
    }
  };

  // 初期値（編集のときは読み込んだ記録）が後から来たら入れる。続きがあればそちらを優先
  const hadInitial = useRef(initial !== undefined);
  useEffect(() => {
    if (!hadInitial.current && initial !== undefined) {
      hadInitial.current = true;
      setValue((v) => v ?? readStored<T>(keyRef.current) ?? initial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  // 保存データの版が変わった：まだ入力していなければ新しい内容にする。入力していれば conflict で知らせる
  useEffect(() => {
    if (base === undefined) return;
    if (draftBase.current === undefined) {
      draftBase.current = base;
      return;
    }
    if (draftBase.current !== base && !touched.current && initial !== undefined) {
      draftBase.current = base;
      setValue(initial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base]);

  const update = useCallback((next: T | ((v: T) => T)) => {
    touched.current = true;
    setValue((v) => {
      const n = typeof next === 'function' ? (next as (v: T) => T)(v as T) : next;
      write(n);
      return n;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /** 下書きを消す（保存した・元に戻した）。このあと保存データが変わったら、黙って新しい内容にする */
  const clear = useCallback(() => {
    touched.current = false;
    try {
      localStorage.removeItem(keyRef.current);
    } catch {
      /* 何もしない */
    }
  }, []);
  const conflict = touched.current && base !== undefined && draftBase.current !== undefined && draftBase.current !== base;
  /** 保存した（新しい）内容を使う：下書きを捨てて、いまの保存データに戻す */
  const takeSaved = useCallback(() => {
    clear();
    draftBase.current = base;
    touched.current = false;
    setRestored(false);
    if (initial !== undefined) setValue(initial);
    rerender((n) => n + 1);
  }, [base, initial, clear]);
  /** この下書きを使う：新しい保存データの上に、この下書きで保存してよいことにする */
  const keepDraft = useCallback(() => {
    draftBase.current = base;
    setValue((v) => {
      if (v !== undefined) write(v);
      return v;
    });
    rerender((n) => n + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base]);
  return { value, setValue: update, clear, restored, saveFailed, conflict, takeSaved, keepDraft, base: draftBase.current };
}
