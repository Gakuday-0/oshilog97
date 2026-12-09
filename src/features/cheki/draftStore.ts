/**
 * 新しいチェキを登録する流れ（取り込み → 編集 → 情報）の途中の状態。
 * 画面をまたいで持つため sessionStorage に置く（アプリを閉じると消える）。
 */
import type { ChekiEdit } from '../../domain/types';

export interface ChekiDraft {
  /** 取り込んだままの画像（data URL） */
  image: string;
  source: 'camera' | 'library' | 'sample';
  edit: ChekiEdit;
  /** 編集を確定した結果（「次へ」で作る） */
  result?: { image: string; edit?: ChekiEdit };
}

const KEY = 'oshilog97:cheki-draft';

export const DEFAULT_EDIT: ChekiEdit = { rotation: 0, brightness: 100, contrast: 100, crop: 'cheki' };

export function getDraft(): ChekiDraft | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as ChekiDraft) : null;
  } catch {
    return null;
  }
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

export function clearDraft(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* 何もしない */
  }
}
