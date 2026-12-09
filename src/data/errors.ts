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
  if (e instanceof StorageReadOnlyError || e instanceof StorageFullError || e instanceof ValidationError || e instanceof ConflictError) return e.message;
  return fallback;
}

/** 保存する値がおかしい（枚数・金額がマイナス、内訳が撮った枚数より多い、日付がない など）。画面の確認をすり抜けても、データ層で止める */
export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

/** 読んだあとに、ほかの画面・ほかの端末で同じものが変わっていた（上書きしない） */
export class ConflictError extends Error {
  constructor(message = 'ほかの画面で先に変更されていました。新しい内容を読み込んでから、もう一度保存してください') {
    super(message);
    this.name = 'ConflictError';
  }
}

/** 端末の保存容量を超えたとき */
export class StorageFullError extends Error {
  constructor() {
    super('端末の保存容量の上限に達しました。いらないチェキの画像を消すと空きができます');
    this.name = 'StorageFullError';
  }
}
