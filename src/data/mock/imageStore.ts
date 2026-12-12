/**
 * チェキの画像の保管庫（記録の文字データとは別に置く）。
 * - ブラウザー・アプリ：IndexedDB（localStorage より大きく持てる。1枚ずつ読み書きする）
 * - テスト・IndexedDB が無いとき：メモリーの中だけ
 * Supabase に移すときは Storage のバケットがこの役になる。
 */
export interface ImageStore {
  put(key: string, dataUrl: string): Promise<void>;
  get(key: string): Promise<string | undefined>;
  remove(key: string): Promise<void>;
  /** 入っているキーの一覧（使われていない画像の片付けに使う） */
  keys(): Promise<string[]>;
  /** すべて消す（「記録をすべて消す」など） */
  clear(): Promise<void>;
}

export function createMemoryImageStore(): ImageStore {
  const map = new Map<string, string>();
  return {
    put: async (k, v) => void map.set(k, v),
    get: async (k) => map.get(k),
    remove: async (k) => void map.delete(k),
    keys: async () => [...map.keys()],
    clear: async () => map.clear(),
  };
}

const DB_NAME = 'oshilog97-images';
const STORE = 'images';

/** dbName を変えると別の保管庫になる（入力途中の画像は 'oshilog97-drafts'） */
export function createIndexedDbImageStore(idb: IDBFactory, dbName = DB_NAME): ImageStore {
  let dbp: Promise<IDBDatabase> | undefined;
  const open = () =>
    (dbp ??= new Promise<IDBDatabase>((resolve, reject) => {
      const req = idb.open(dbName, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('画像の保管庫を開けませんでした'));
    }));
  const run = <T>(mode: IDBTransactionMode, fn: (st: IDBObjectStore) => IDBRequest): Promise<T> =>
    open().then(
      (db) =>
        new Promise<T>((resolve, reject) => {
          const tx = db.transaction(STORE, mode);
          const req = fn(tx.objectStore(STORE));
          tx.oncomplete = () => resolve(req.result as T);
          tx.onerror = () => reject(tx.error ?? new Error('画像の保存に失敗しました'));
          tx.onabort = () => reject(tx.error ?? new Error('画像の保存に失敗しました'));
        }),
    );
  return {
    put: (k, v) => run<void>('readwrite', (st) => st.put(v, k)).then(() => undefined),
    get: (k) => run<string | undefined>('readonly', (st) => st.get(k)),
    remove: (k) => run<void>('readwrite', (st) => st.delete(k)).then(() => undefined),
    keys: () => run<IDBValidKey[]>('readonly', (st) => st.getAllKeys()).then((ks) => ks.map(String)),
    clear: () => run<void>('readwrite', (st) => st.clear()).then(() => undefined),
  };
}

export function createDefaultImageStore(dbName?: string): ImageStore {
  return typeof indexedDB !== 'undefined' ? createIndexedDbImageStore(indexedDB, dbName) : createMemoryImageStore();
}
