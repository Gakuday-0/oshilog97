# Supabase への接続（未実装）

このフォルダーは、Supabase に接続する実装を置く場所です。**いまは何も実装していません。**

## 差し替えの手順（予定）

1. `@supabase/supabase-js` を入れる。
2. `src/data/repositories.ts` の `Repositories` を満たす `createSupabaseRepositories(client)` をここに作る。
3. `src/app/App.tsx` で `createMockRepositories()` の代わりに使う（画面は直さなくてよい）。

## テーブルの案

| リポジトリ | テーブル | 備考 |
| --- | --- | --- |
| directory | `agencies` `groups` `members` `venues` | 運営が管理。利用者は読み取りだけ（RLS） |
| content | `news` `features` | 編集部が管理。読み取りだけ |
| oshi | `oshi_entries` | `user_id` ごと。RLS で本人だけ |
| cheki | `chekis` ＋ Storage の `cheki-images` バケット | `image` は Storage のパスにする |
| activity | `attendance_records` `expenses` | `user_id` ごと |
| user | `profiles` `user_settings` | 会員情報は課金の仕組みと一緒に決める |

- 地域は `regions` `prefectures` を表にして、名鑑の各テーブルに `prefecture_id` を持たせる（全国展開のとき地方を足すだけでよい）。
- 日付は `date` 型、金額は `integer`（円）。
