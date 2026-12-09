/**
 * 新しいチェキを登録する流れ（取り込み → 編集 → 情報）の途中の状態。
 * アプリを閉じても続きから始められるよう、端末に残す（7日たったら捨てる）。
 * - 画像（取り込んだ画像・編集を確定した画像）：画像の下書き用の保管庫（IndexedDB 'oshilog97-drafts'）。大きいので localStorage に入れない
 * - 画像以外（編集の値・引き継ぎ・記録）：KEY（localStorage）
 * - 情報の入力欄：FORM_KEY（localStorage。入力のたびに書く。編集の画面に戻っても消えない）
 * 開いている間は、読んだ下書きをメモリーにも持つ（画面をまたいですぐ読めるように）。
 */
import { useEffect, useState } from 'react';
import type { ChekiEdit, ChekiKind } from '../../domain/types';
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
  /** どのグループのチェキか（兼任の人を選んだとき）。'' は撮った日の所属から決める */
  groupId: string;
  /** 参戦記録につなぐとき、記録のチェキ代にこの金額を足すか。'' は決まりどおり（記録のチェキ代が0円なら足す） */
  priceLink: '' | 'add' | 'keep';
  /** 参戦記録から外すとき、記録のチェキ代からこの金額を引くか。'' は決まりどおり（記録のチェキ代が金額以上なら引く） */
  priceUnlink: '' | 'subtract' | 'keep';
}

export const EMPTY_FORM: ChekiFormValues = { memberIds: [], takenOn: '', recordId: '', eventName: '', venueId: '', kind: 'two_shot', priceYen: 0, tags: '', memo: '', groupId: '', priceLink: '', priceUnlink: '' };

/** 「続けて追加」で前のチェキから引き継ぐ情報 */
export type ChekiCarry = Pick<ChekiFormValues, 'takenOn' | 'venueId' | 'memberIds' | 'recordId' | 'eventName'>;

export interface ChekiDraft {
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
const IMG_SOURCE = 'source';
const IMG_RESULT = 'result';

export const DEFAULT_EDIT: ChekiEdit = { rotation: 0, brightness: 100, contrast: 100, crop: 'cheki' };

/** 画像以外の下書き（localStorage に入れる形） */
type DraftMeta = Omit<ChekiDraft, 'image' | 'result'> & { result?: { edit?: ChekiEdit }; savedAt: number };

let images: ImageStore | undefined;
const imageStore = () => (images ??= createDefaultImageStore('oshilog97-drafts'));
/** テスト用：画像の保管庫を差しかえる */
export function setDraftImageStoreForTest(store: ImageStore) {
  images = store;
  mem = null;
}
/** 開いている間の下書き（画像も入った形） */
let mem: ChekiDraft | null = null;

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

/** 開いている間の下書き（アプリを開き直したあとは loadDraft で読む） */
export function getDraft(): ChekiDraft | null {
  return mem;
}

/** 端末に残した下書きを読む（画像は保管庫から）。画像が無ければ null */
export async function loadDraft(): Promise<ChekiDraft | null> {
  if (mem) return mem;
  const meta = read<DraftMeta>(KEY);
  if (!meta) return null;
  const [image, result] = await Promise.all([imageStore().get(IMG_SOURCE).catch(() => undefined), imageStore().get(IMG_RESULT).catch(() => undefined)]);
  if (!image) return null;
  const { savedAt: _s, result: r, ...rest } = meta;
  mem = { ...rest, image, ...(r && result ? { result: { image: result, ...(r.edit ? { edit: r.edit } : {}) } } : {}) };
  return mem;
}

/**
 * 下書きを残す。画像以外が書けなければ false（容量を超えた）。
 * 画像は保管庫へ裏で入れる（入れられなくても、開いている間はメモリーにある）。
 */
export function setDraft(d: ChekiDraft): boolean {
  const prevImage = mem?.image;
  const prevResult = mem?.result?.image;
  const { image, result, ...rest } = d;
  const meta: DraftMeta = { ...rest, ...(result ? { result: result.edit ? { edit: result.edit } : {} } : {}), savedAt: Date.now() };
  try {
    localStorage.setItem(KEY, JSON.stringify(meta));
  } catch {
    return false;
  }
  mem = d;
  const st = imageStore();
  if (image !== prevImage) void st.put(IMG_SOURCE, image).catch(() => undefined);
  if (result?.image !== prevResult) void (result ? st.put(IMG_RESULT, result.image) : st.remove(IMG_RESULT)).catch(() => undefined);
  return true;
}

/** 途中の画像があるか（中身は読まない） */
export function hasDraft(): boolean {
  return !!mem || !!read<DraftMeta>(KEY);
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
export function clearDraft(): void {
  mem = null;
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(FORM_KEY);
  } catch {
    /* 何もしない */
  }
  void imageStore().clear().catch(() => undefined);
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
