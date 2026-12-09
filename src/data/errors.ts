/** データ層のエラー（実装によらず画面が判定できるよう、ここに置く） */

/** 端末の保存容量を超えたとき */
export class StorageFullError extends Error {
  constructor() {
    super('端末の保存容量の上限に達しました（プロトタイプは画像を端末の中に保存しています）');
    this.name = 'StorageFullError';
  }
}
