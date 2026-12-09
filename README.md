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

データはブラウザーの中（localStorage）に保存する。最初の状態に戻すときは、マイページ →「各種設定」→「見本に戻す」。

## テスト

| コマンド | 中身 |
|---|---|
| `npm run typecheck` | 型のチェック |
| `npm test` | 単体テスト（テーマの見やすさ・集計・データの窓口・見出しの区切り） |
| `npm run build` | 組み立て（`dist/`） |
| `npm run e2e` | 全画面を3つの小さいスマホの幅で開いて確かめる（先に `npm run build`） |
| `node tests/e2e/flows.mjs` | 主な操作の流れ17件（先に `npm run build`） |
| `npm run shots` | スクリーンショットを作り直す（`docs/screenshots/`。先に `npm run build`） |

画面のテストは Playwright と Chromium が入っている前提（この環境には入っている）。

## アプリにするとき（まだ）

Capacitor の設定（`capacitor.config.ts`）だけある。iOS・Android の中身はまだ足していない。

```sh
npm run build
npx cap add ios        # Mac と Xcode が必要
npx cap add android    # Android Studio が必要
npx cap sync
```

## 構成

Vite 8 ＋ React 19 ＋ TypeScript 5.9 ＋ React Router 7 ＋ Capacitor 8。
画面（`src/features`）はデータの窓口（`src/data/repositories.ts`）だけを使い、いまは仮データ（`src/data/mock`）につないでいる。Supabase に替えるときの案は `src/data/supabase/README.md`。
