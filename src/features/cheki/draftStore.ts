/**
 * 新しいチェキを登録する流れ（取り込み → 編集 → 情報）の途中の状態。
 * 画面をまたいで持つため sessionStorage に置く（アプリを閉じると消える）。
 * - 画像と編集：KEY（大きいので、入力のたびには書かない）
 * - 情報の入力欄：FORM_KEY（入力のたびに書く。編集の画面に戻っても消えない）
 */
import type { ChekiEdit, ChekiKind } from '../../domain/types';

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
}

export const EMPTY_FORM: ChekiFormValues = { memberIds: [], takenOn: '', recordId: '', eventName: '', venueId: '', kind: 'two_shot', priceYen: 0, tags: '', memo: '' };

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

export const DEFAULT_EDIT: ChekiEdit = { rotation: 0, brightness: 100, contrast: 100, crop: 'cheki' };

function read<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function getDraft(): ChekiDraft | null {
  return read<ChekiDraft>(KEY);
}

/** 保存できたら true（容量を超えたら false） */
export function setDraft(d: ChekiDraft): boolean {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(d));
    return true;
  } catch {
    return false;
  }
}

/** 途中の画像があるか（中身は読まない） */
export function hasDraft(): boolean {
  try {
    return sessionStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

/** 情報の入力欄の途中の値 */
export function getDraftForm(): ChekiFormValues | null {
  const v = read<Partial<ChekiFormValues>>(FORM_KEY);
  return v ? { ...EMPTY_FORM, ...v } : null;
}
export function setDraftForm(v: ChekiFormValues | null): void {
  try {
    if (v) sessionStorage.setItem(FORM_KEY, JSON.stringify(v));
    else sessionStorage.removeItem(FORM_KEY);
  } catch {
    /* 覚えられなくても入力は続けられる */
  }
}

/** 流れを終えた・やめたとき（画像も入力欄も消す） */
export function clearDraft(): void {
  try {
    sessionStorage.removeItem(KEY);
    sessionStorage.removeItem(FORM_KEY);
  } catch {
    /* 何もしない */
  }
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
