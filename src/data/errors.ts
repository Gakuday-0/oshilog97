/** データ層のエラー（実装によらず画面が判定できるよう、ここに置く） */

/**
 * 保存を止めているとき（新しい版のアプリのデータを読んだ・壊れたデータを保管できなかった）。
 * 書き込みは成功したふりをせず、このエラーを返す。
 */
export class StorageReadOnlyError extends Error {
  constructor(message = 'この記録は新しい版のアプリで保存されたため、この版では変更できません。アプリを最新にしてください') {
    super(message);
    this.name = 'StorageReadOnlyError';
  }
}

/**
 * 画面に出すエラーの文。保存を止めている・容量がないときは、その理由をそのまま出す（ほかは fallback）。
 */
export function userMessage(e: unknown, fallback: string): string {
  if (e instanceof StorageReadOnlyError || e instanceof StorageFullError) return e.message;
  return fallback;
}

/** 端末の保存容量を超えたとき */
export class StorageFullError extends Error {
  constructor() {
    super('端末の保存容量の上限に達しました。いらないチェキの画像を消すと空きができます');
    this.name = 'StorageFullError';
  }
}
