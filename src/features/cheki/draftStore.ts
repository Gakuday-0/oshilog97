/**
 * 新しいチェキを登録する流れ（取り込み → 編集 → 情報）の途中の状態。
 * アプリを閉じても続きから始められるよう、端末に残す（7日たったら捨てる）。
 * - 画像（取り込んだ画像・編集を確定した画像）：画像の下書き用の保管庫（IndexedDB 'oshilog97-drafts'）。大きいので localStorage に入れない。
 *   世代つきのキーで入れ、全部入れ終えてから切り替える（setDraft は入れ終えるまで待つ）
 * - 画像以外（編集の値・引き継ぎ・記録）：KEY（localStorage）。編集の値は変えるたびに残す（saveDraftEdit）
 * - 情報の入力欄：FORM_KEY（localStorage。入力のたびに書く。編集の画面に戻っても消えない）
 * 開いている間は、読んだ下書きをメモリーにも持つ（画面をまたいですぐ読めるように）。
 */
import { useEffect, useState } from 'react';
import type { ChekiEdit, ChekiKind } from '../../domain/types';
import type { ChekiLinkChoice, ChekiSyncChoice, ChekiUnlinkChoice } from '../../domain/aggregate';
import { createDefaultImageStore, type ImageStore } from '../../data/mock/imageStore';

/** チェキの情報の入力欄 */
export interface ChekiFormValues {
  memberIds: string[];
  takenOn: string;
  recordId: string;
  eventName: string;
  venueId: string;
  kind: ChekiKind;
  priceYen: number;
  tags: string;
  memo: string;
  /** どのグループのチェキか（前の版の入力。1人目の人）。'' は撮った日の所属から決める */
  groupId: string;
  /** 兼任の人ごとに、どのグループとして撮ったか（メンバーID → グループID）。無い人は撮った日の所属から決める */
  memberGroups?: Record<string, string>;
  /** 参戦記録につなぐとき、記録のチェキ代にこの金額を足すか。'' は決まりどおり（planChekiMoney） */
  priceLink: ChekiLinkChoice;
  /** 参戦記録から外すとき、記録のチェキ代からこのチェキの分を引くか。'' は決まりどおり（引く） */
  priceUnlink: ChekiUnlinkChoice;
  /** つないだまま金額を変えたとき、記録のチェキ代も直すか。'' は決まりどおり（直す） */
  priceSync?: ChekiSyncChoice;
  /**
   * 上の3つを選んだときの「つなぎ先と金額」（priceKey）。つなぎ先か金額が変わったら選び直し（決まりどおりに戻す）。
   * 別の公演・別の金額に、前の選択が引き継がれないように。
   */
  priceFor?: string;
}

export const EMPTY_FORM: ChekiFormValues = { memberIds: [], takenOn: '', recordId: '', eventName: '', venueId: '', kind: 'two_shot', priceYen: 0, tags: '', memo: '', groupId: '', priceLink: '', priceUnlink: '' };
/** 金額の選択が、いまのつなぎ先と金額のものか */
export const priceKey = (f: Pick<ChekiFormValues, 'recordId' | 'priceYen'>) => `${f.recordId}|${f.priceYen}`;

/** 「続けて追加」で前のチェキから引き継ぐ情報 */
export type ChekiCarry = Pick<ChekiFormValues, 'takenOn' | 'venueId' | 'memberIds' | 'recordId' | 'eventName'>;

export interface ChekiDraft {
  replacing?: { id: string; version: string };
  /** 取り込んだままの画像（data URL） */
  image: string;
  source: 'camera' | 'library' | 'sample';
  edit: ChekiEdit;
  /** 編集を確定した結果（「次へ」で作る） */
  result?: { image: string; edit?: ChekiEdit };
  /** 続けて追加のときの、前のチェキの情報 */
  carry?: ChekiCarry;
  /** 参戦記録から追加したとき（/cheki/new?recordId=…）の記録。その記録につないだ状態で始める */
  recordId?: string;
}

const KEY = 'oshilog97:cheki-draft';
const FORM_KEY = 'oshilog97:cheki-draft-form';
const DONE_KEY = 'oshilog97:cheki-draft-done';
/** 下書きを残す日数 */
const TTL_MS = 7 * 24 * 60 * 60 * 1000;
const imgKey = (gen: string, which: 'source' | 'result') => `${gen}:${which}`;

export const DEFAULT_EDIT: ChekiEdit = { rotation: 0, brightness: 100, contrast: 100, crop: 'cheki' };

/**
 * 画像以外の下書き（localStorage に入れる形）。
 * gen は画像の「世代」：画像を入れ替えるたびに新しい世代のキーで保管庫に入れ、全部入れ終えてから gen を切り替える。
 * 途中で閉じても、前の世代（直前にちゃんと残せた下書き）がそのまま読める。新しい画像と古い画像が混ざらない。
 */
type DraftMeta = Omit<ChekiDraft, 'image' | 'result'> & { result?: { edit?: ChekiEdit }; savedAt: number; gen: string; hasResult: boolean };

let images: ImageStore | undefined;
const imageStore = () => (images ??= createDefaultImageStore('oshilog97-drafts'));
/** テスト用：画像の保管庫を差しかえる */
export function setDraftImageStoreForTest(store: ImageStore) {
  images = store;
  mem = null;
  memGen = undefined;
}
/** 開いている間の下書き（画像も入った形）と、その画像の世代 */
let mem: ChekiDraft | null = null;
let memGen: string | undefined;
/** 書き込みを1つずつ順に行う（前の書き込みの途中で次が始まって、世代が入れ違わないように） */
let queue: Promise<unknown> = Promise.resolve();
const serial = <T,>(fn: () => Promise<T>): Promise<T> => {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
};

function read<T extends { savedAt?: number }>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const v = JSON.parse(raw) as T;
    if (typeof v.savedAt === 'number' && Date.now() - v.savedAt > TTL_MS) {
      localStorage.removeItem(key);
      return null;
    }
    return v;
  } catch {
    return null;
  }
}
const readMeta = () => {
  const m = read<DraftMeta>(KEY);
  return m && typeof m.gen === 'string' ? m : null;
};
const newGen = () => `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** 開いている間の下書き（アプリを開き直したあとは loadDraft で読む） */
export function getDraft(): ChekiDraft | null {
  return mem;
}

/** 端末に残した下書きを読む（画像は保管庫から）。画像が無ければ null */
export async function loadDraft(): Promise<ChekiDraft | null> {
  if (mem) return mem;
  const meta = readMeta();
  if (!meta) {
    await cleanupDraftImages();
    return null;
  }
  const st = imageStore();
  const [image, result] = await Promise.all([
    st.get(imgKey(meta.gen, 'source')).catch(() => undefined),
    meta.hasResult ? st.get(imgKey(meta.gen, 'result')).catch(() => undefined) : Promise.resolve(undefined),
  ]);
  if (!image) return null;
  const { savedAt: _s, result: r, gen, hasResult: _h, ...rest } = meta;
  mem = { ...rest, image, ...(r && result ? { result: { image: result, ...(r.edit ? { edit: r.edit } : {}) } } : {}) };
  memGen = gen;
  return mem;
}

function metaOf(d: ChekiDraft, gen: string): DraftMeta {
  const { image: _i, result, ...rest } = d;
  return { ...rest, ...(result ? { result: result.edit ? { edit: result.edit } : {} } : {}), hasResult: !!result, savedAt: Date.now(), gen };
}

/**
 * 下書きを残す。画像も保管庫に入れ終えてから true を返す（入れ終える前に画面を進めない）。
 * 残せなければ false（容量を超えたなど）。そのときも、開いている間はメモリーにあるので流れは続けられる。
 * 画像が変わったときは新しい世代に入れ、入れ終えてから切り替え、前の世代を消す。
 */
export function setDraft(d: ChekiDraft): Promise<boolean> {
  const prev = mem;
  mem = d;
  return serial(async () => {
    const st = imageStore();
    const sameImages = !!memGen && prev?.image === d.image && prev?.result?.image === d.result?.image;
    if (sameImages && memGen) {
      try {
        localStorage.setItem(KEY, JSON.stringify(metaOf(d, memGen)));
        return true;
      } catch {
        return false;
      }
    }
    const gen = newGen();
    const written: string[] = [];
    try {
      await st.put(imgKey(gen, 'source'), d.image);
      written.push(imgKey(gen, 'source'));
      if (d.result) {
        await st.put(imgKey(gen, 'result'), d.result.image);
        written.push(imgKey(gen, 'result'));
      }
      localStorage.setItem(KEY, JSON.stringify(metaOf(d, gen)));
    } catch {
      for (const k of written) await st.remove(k).catch(() => undefined);
      return false;
    }
    const old = memGen;
    memGen = gen;
    if (old) {
      await st.remove(imgKey(old, 'source')).catch(() => undefined);
      await st.remove(imgKey(old, 'result')).catch(() => undefined);
    }
    return true;
  });
}

/**
 * 編集の値だけを残す（切り抜き・回転・明るさを変えるたび。画像は入れ直さない）。
 * 「次へ」を押す前にアプリを閉じても、編集の途中から続けられる。
 */
export function saveDraftEdit(edit: ChekiEdit): boolean {
  if (!mem) return false;
  mem = { ...mem, edit };
  if (!memGen) return false;
  try {
    localStorage.setItem(KEY, JSON.stringify(metaOf(mem, memGen)));
    return true;
  } catch {
    return false;
  }
}

/** 途中の画像があるか（中身は読まない） */
export function hasDraft(): boolean {
  return !!mem || !!readMeta();
}

/**
 * 使われていない下書きの画像を消す（開いたときに呼ぶ）。
 * 期限が切れた・やめた下書きの画像、前の世代の残りが、端末に残り続けないように。
 */
export function cleanupDraftImages(): Promise<void> {
  return serial(async () => {
    const meta = readMeta();
    const gen = mem ? memGen : meta?.gen;
    const st = imageStore();
    const keys = await st.keys().catch(() => [] as string[]);
    for (const k of keys) if (!gen || !k.startsWith(`${gen}:`)) await st.remove(k).catch(() => undefined);
  });
}

/** 下書きを読む（開き直したあとは保管庫から読み終えるまで loading） */
export function useChekiDraft(): { draft: ChekiDraft | null; loading: boolean } {
  const [state, setState] = useState(() => {
    const d = getDraft();
    return { draft: d, loading: !d && hasDraft() };
  });
  useEffect(() => {
    if (!state.loading) return;
    let alive = true;
    loadDraft().then(
      (draft) => alive && setState({ draft, loading: false }),
      () => alive && setState({ draft: null, loading: false }),
    );
    return () => {
      alive = false;
    };
  }, [state.loading]);
  return state;
}

/** 情報の入力欄の途中の値 */
export function getDraftForm(): ChekiFormValues | null {
  const v = read<Partial<ChekiFormValues> & { savedAt?: number }>(FORM_KEY);
  if (!v) return null;
  const { savedAt: _s, ...rest } = v;
  return { ...EMPTY_FORM, ...rest };
}
export function setDraftForm(v: ChekiFormValues | null): void {
  try {
    if (v) localStorage.setItem(FORM_KEY, JSON.stringify({ ...v, savedAt: Date.now() }));
    else localStorage.removeItem(FORM_KEY);
  } catch {
    /* 覚えられなくても入力は続けられる */
  }
}

/** 流れを終えた・やめたとき（画像も入力欄も消す） */
export function clearDraft(): Promise<void> {
  mem = null;
  memGen = undefined;
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(FORM_KEY);
  } catch {
    /* 何もしない */
  }
  return serial(() => imageStore().clear().catch(() => undefined));
}

/**
 * 登録を終えた印。登録のあと詳細から「戻る」と、履歴に残った編集・情報の画面に戻ることがあるので、
 * その画面は印を見てアルバムへ移す（新しく追加を始めたら消す）。
 */
export function markFlowDone(done: boolean): void {
  try {
    if (done) sessionStorage.setItem(DONE_KEY, '1');
    else sessionStorage.removeItem(DONE_KEY);
  } catch {
    /* 何もしない */
  }
}
export function isFlowDone(): boolean {
  try {
    return sessionStorage.getItem(DONE_KEY) === '1';
  } catch {
    return false;
  }
}
