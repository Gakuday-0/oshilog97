# 推しLOG97（プロトタイプ）

名古屋・東海の地下アイドルの名鑑と、推し活の記録のアプリ。
いまは**仮データで全画面の見た目と画面の移動が動くプロトタイプ**。出てくる人・グループ・会場はすべて架空。

- 設計・画面一覧・画面遷移図・実装済み／未実装・テスト結果・今後の課題 → `docs/設計書.md`
- 見た目の決まり → `docs/デザイン方針.md`
- 画面の画像 → `docs/screenshots/`

## 動かし方

```sh
npm install
npm run dev          # http://localhost:5173/
```

URL に付けられるもの（確認用）：

| 付けるもの | 中身 |
|---|---|
| `?now=2026-12-09` | 「今日」を固定する（誕生日・今月の集計の確認） |
| `?debugSafeArea=1` | iPhone の切り欠き（上47px・下34px）を再現する |

例：`http://localhost:5173/?now=2026-12-09&debugSafeArea=1#/directory`

データは端末（localStorage・IndexedDB）に保存する。最初の状態に戻すときは、マイページ →「各種設定」→「見本に戻す」。

## テスト

| コマンド | 中身 |
|---|---|
| `npm run typecheck` | 型のチェック |
| `npm test` | 単体テスト（テーマの見やすさ・集計・データの窓口・見出しの区切り） |
| `npm run build` | 組み立て（`dist/`） |
| `npm run e2e` | 全画面を3つの小さいスマホの幅で開いて確かめる（先に `npm run build`） |
| `node tests/e2e/flows.mjs` | 主な操作の流れ26件（先に `npm run build`） |
| `npm run shots` | スクリーンショットを作り直す（`docs/screenshots/`。先に `npm run build`） |

画面のテスト前に `npx playwright install chromium webkit` を実行する。

- `node tests/e2e/transfer.mjs` で再編集・画像付き復元・月別内訳を両ブラウザーで検証。
- `node tests/e2e/cloud.mjs` でメール認証・クラウド保存・掲載申請を仮の接続先で検証。

## iOS・Android と外部サービス

`npm run cap:sync` で両方のアプリに画面とプラグインを反映する。設定なしでは架空のデータで動作する。認証・クラウド・掲載・購入・配信は [接続設定](docs/接続設定.md) を参照。

## 構成

Vite 8 ＋ React 19 ＋ TypeScript 5.9 ＋ React Router 7 ＋ Capacitor 8。
端末を主な保存先とし、利用者が選んだときに画像付きデータをクラウドへ保存・復元する。
