# Supabase への接続（未実装）

このフォルダーは、Supabase に接続する実装を置く場所です。**いまは何も実装していません。**

## 差し替えの手順（予定）

画面は「データの窓口」（`src/data/repositories.ts`）だけを使うので、窓口を Supabase 版に替えれば画面の大部分はそのまま使える。ただし「1行替えれば終わり」ではない。次も合わせて作る。

1. `@supabase/supabase-js` を入れ、`Repositories` を満たす `createSupabaseRepositories(client)` をここに作る。
2. ログイン（Supabase Auth）と、端末の中のデータ（保存データ v2）を初めてのログインのときにクラウドへ移す流れ。
3. チェキの画像：Storage にアップロードし、`imageUrl(key)` で署名つき URL を返す（期限が切れたら引き直す）。
4. 通信の失敗：窓口は例外を投げる。画面は `QueryView`（読み込み中・失敗・空・中身）で出し分ける。
5. 読み直しの範囲：書き込みのあとは、関係する札（`QueryTag`）の読み込みだけをやり直す（`useMutation(fn, tags)`）。
6. 名鑑：画面は全件を読まない。検索はページ分け（`limit`・`offset`・`count`）、ID の引き当ては `getMany` をまとめて呼ぶ（`src/data/directoryCache.ts`）。
7. `src/app/App.tsx` で `createMockRepositories()` の代わりに使う。

## テーブルの案

| リポジトリ | テーブル | 備考 |
| --- | --- | --- |
| directory | `agencies` `groups` `group_prefectures` `members` `member_affiliations` `member_former_names` `venues` | 運営が管理。利用者は読み取りだけ（RLS） |
| content | `news` `features` | 編集部が管理。読み取りだけ |
| oshi | `oshi_entries` | `user_id` ごと。RLS で本人だけ |
| cheki | `chekis` `cheki_members` ＋ Storage の `cheki-images` バケット | `image_key`・`thumb_key` は Storage のパス（表示用の URL は持たない） |
| activity | `attendance_records` `attendance_groups` `attendance_cheki_by_member` `expenses` | `user_id` ごと |
| user | `profiles` `user_settings` | 会員情報は課金の仕組みと一緒に決める |

## 決めたデータの決まり（Supabase に移す前に固めたもの）

| データ | 決まり |
| --- | --- |
| メンバー | 人の ID（`members.id`）は移籍・改名・卒業でも変えない。所属は `member_affiliations`（`group_id`・`role`〔正規・兼任・研究生〕・`from`・`to`・`end_reason`〔卒業・移籍・解散〕）。`members.group_id` は代表の所属（表示用）。前の活動名は `member_former_names` |
| グループ | 本拠地は `prefecture_id`。ほかによく活動する地域は `group_prefectures`。`status` は活動中・活動休止・解散 |
| チェキ | `image_key`（必須）・`thumb_key`（一覧用）。写っているメンバーは `cheki_members`（複数）。`group_id` は撮った日の所属 |
| 参戦記録 | `chekiCount`（撮った枚数の合計）＋ `attendance_cheki_by_member`（メンバー別の枚数）。合計より少ない分は「メンバー未設定」。出演グループは当時のまま `attendance_groups` に残す（名鑑が変わっても過去の記録は変わらない） |
| 支出 | 集計のもとは「参戦記録の費用」「支出」「参戦記録につながっていないチェキの金額」の3つ。記録につないだチェキの金額は記録のチェキ代に含まれるので足さない（`src/domain/aggregate.ts` の先頭）。手で入れる支出が同じ日の記録と重なりそうなら画面で注意する。記録を消してもチェキは残し、つながりだけ外す |
| 推し登録 | `unique(user_id, target_type, target_id)`。最推しは「メンバー1人」「グループ1組」まで（`unique(user_id, target_type) where level = 'main'` の部分一意インデックス） |
| ユーザーデータ | すべて `user_id` を持ち、RLS で本人だけ。保存データには版（`schema`）を持ち、古い版は移し替え、新しい版・壊れたデータは上書きしない |

- 地域は `regions` `prefectures` を表にして、名鑑の各テーブルに `prefecture_id` を持たせる（全国展開のとき地方を足すだけでよい）。画面は「東海」と直接書かず、設定の `regionId` から引く（`src/app/region.ts`）。
- 日付は `date` 型、金額は `integer`（円）。
