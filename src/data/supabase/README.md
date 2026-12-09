# Supabase への接続（未実装）

このフォルダーは、Supabase に接続する実装を置く場所です。**いまは何も実装していません。**
ここには、作るときに判断がぶれないよう「決まり」だけを書いておく。端末の中の実装（`src/data/mock/`）は、この決まりに合わせてある。

## 差し替えの手順（予定）

画面は「データの窓口」（`src/data/repositories.ts`）だけを使うので、窓口を Supabase 版に替えれば画面の大部分はそのまま使える。ただし「1行替えれば終わり」ではない。次も合わせて作る。

1. `@supabase/supabase-js` を入れ、`Repositories` を満たす `createSupabaseRepositories(client)` をここに作る。
2. ログイン（Supabase Auth）と、端末の中のデータ（保存データ v2）を初めてのログインのときにクラウドへ移す流れ（下の D05）。
3. チェキの画像：Storage にアップロードし、`imageUrlWithExpiry(key)` で署名つき URL と期限を返す（画面の `useChekiImage` が期限の前に引き直す）。
4. 通信の失敗：窓口は例外を投げる。画面は `QueryView`（読み込み中・失敗・空・中身）で出し分け、前に読んだ中身があれば中身を出したまま上に知らせる。
5. 読み直しの範囲：書き込みのあとは、関係する札（`QueryTag`）の読み込みだけをやり直す（`useMutation(fn, tags)`）。
6. 名鑑：画面は全件を読まない。検索はページ分け（`limit`・`offset`・`count`）、ID の引き当ては `getMany` をまとめて呼ぶ（`src/data/directoryCache.ts`）。チェキのアルバムも同じ（`list` の `limit`・`count`・`facets`）。
7. 保存できない状態（新しい版のデータ・保管の失敗）では、書き込みは `StorageReadOnlyError` を返す。成功したふりをしない。
8. `src/app/App.tsx` で `createMockRepositories()` の代わりに使う。

## テーブルの案

| リポジトリ | テーブル | 備考 |
| --- | --- | --- |
| directory | `agencies` `groups` `group_prefectures` `members` `member_affiliations` `member_former_names` `venues` | 運営が管理。利用者は読み取りだけ（RLS） |
| content | `news` `news_groups` `news_members` `features` `feature_groups` | 編集部が管理。読み取りだけ。掲載対象は関係テーブル（D09） |
| oshi | `oshi_entries` | `user_id` ごと。RLS で本人だけ |
| cheki | `chekis` `cheki_members` ＋ Storage の `cheki-images` バケット | `image_key`・`thumb_key` は Storage のパス（表示用の URL は持たない） |
| activity | `attendance_records` `attendance_groups` `attendance_members` `attendance_cheki_shots` `attendance_cheki_shot_members` `expenses` | `user_id` ごと |
| user | `profiles` `user_settings` `migrations` | 会員情報は課金の仕組みと一緒に決める。`migrations` は端末からの移し替えの記録（D05） |

## 決めたデータの決まり

| データ | 決まり |
| --- | --- |
| メンバー | 人の ID（`members.id`）は移籍・改名・卒業でも変えない。所属は `member_affiliations`（`group_id`・`role`〔正規・兼任・研究生〕・`from`・`to`・`end_reason`〔卒業・移籍・解散〕）。`members.group_id` は代表の所属（表示用）。兼任の日の代表は「正規 → 兼任 → 研究生、同じなら始まりが早い順」（`groupsOn`）。所属の期間がわからない（`from`・`to` が空）ときは「いつでも当てはまる」とみなす。前の活動名は `member_former_names`（`until` はその名前を使った最後の日）。過去の記録・チェキは、その日の活動名（`nameOn`）と所属で出し、いまの名前を添える |
| グループ | 本拠地は `prefecture_id`。ほかによく活動する地域は `group_prefectures`。`status` は活動中・活動休止・解散。**解散・掲載終了でも ID は変えず、行も消さない**（過去の記録が参照するため） |
| チェキ | `image_key`（必須）・`thumb_key`（一覧用）。写っているメンバーは `cheki_members`（複数）。`group_id` は「このチェキのグループ」1つ：利用者が選んだもの → つないだ参戦記録の出演グループ → 撮った日の代表の所属、の順。2つのグループのメンバーが写ったチェキは、メンバーごとの所属を `cheki_members.group_id` に撮った日の所属で持つ |
| 参戦記録 | 推したメンバー（`attendance_members`）と、チェキの内訳（`attendance_cheki_shots`）は別の情報。内訳の1行＝同じ顔ぶれで撮った実物の枚数（`count`）、写ったメンバーは `attendance_cheki_shot_members`。**2人が写った1枚は実物1枚**、メンバーごとの延べにはそれぞれ1枚。`chekiCount`（撮った実物の合計）は内訳とは別に入れ、内訳の合計（実物）を超えない。足りない分は「メンバー未設定」。出演グループは当時のまま `attendance_groups` に残す |
| 支出 | 集計のもとは「参戦記録の費用」「支出」「参戦記録につながっていないチェキの金額」の3つ（`src/domain/aggregate.ts` の先頭）。チェキを記録に**つなぐとき**は、記録のチェキ代に足すかを利用者が選ぶ（記録のチェキ代が0円なら足すのが既定）。**外すとき**は、記録のチェキ代から引くかを選ぶ（記録のチェキ代が金額以上なら引くのが既定）。チェキの保存と記録のチェキ代の変更は同じトランザクションで行う（`ChekiSaveOptions.adjustRecordYen`）。記録を消すとチェキは残り、つながりが外れて、その金額は支出（チェキ）として数えるようになる。手で入れる支出が同じ日の記録と重なりそうなら画面で注意する |
| 推し登録 | `unique(user_id, target_type, target_id)`。最推しは「メンバー1人」「グループ1組」まで（`unique(user_id, target_type) where level = 'main'` の部分一意インデックス）。**最推しの変更は1つのトランザクション**（前の最推しを「推し」に下げる → 新しい最推しを入れる）。関数（RPC）にまとめる |
| ユーザーデータ | すべて `user_id` を持ち、RLS で本人だけ。保存データには版（`schema`）を持ち、古い版は移し替え、新しい版・壊れたデータは上書きしない |

## 作るときの決まり（D01〜D12）

| 番号 | 項目 | 決まり |
| --- | --- | --- |
| D01 | ID | 主キーは `text`。名鑑の ID（`g1`・`m101` など）は運営が決めた文字列のまま。利用者の記録（`chekis`・`attendance_records` など）は端末で作った ID（`cheki_…` など）を**そのまま**使い、クラウドへ移すときも変えない（移し替えのやり直しで重ならないように）。新しく作るものは UUID の文字列 |
| D02 | 履歴の保持 | 改名・移籍・解散のあとも、過去の記録は当時の情報を出す。名鑑側は履歴を消さない（`member_affiliations`・`member_former_names` は追記だけ）。利用者の記録には「当時の所属」（`chekis.group_id`・`attendance_groups`）を持つ |
| D03 | 削除 | 名鑑から掲載を終えても、利用者のチェキ・参戦記録・推し登録は残す（名鑑の行は `status` を変えるだけで消さない）。外部キー：利用者の記録 → 名鑑は `on delete restrict`（名鑑を消せない）。利用者の記録どうし：参戦記録を消す → チェキは `recordId` を `null` にして残す（`on delete set null`）、関係テーブル（`attendance_*`・`cheki_members`）は `on delete cascade`。チェキを消す → Storage の画像も消す（D08） |
| D04 | 同時の更新 | 行ごとに `updated_at` を持ち、書き込みは「読んだときの `updated_at` と同じなら更新」（楽観ロック）。違っていたら画面で「ほかの端末で変更されました。新しい内容を読み込みます」と知らせ、入力途中の値は下書きに残す。最後に書いたほうを黙って勝たせない |
| D05 | クラウドへの移し替え | `migrations` に「端末の ID・始めた時刻・終わった時刻・移した件数」を持つ。行は D01 の ID のまま `upsert`（同じ移し替えをやり直しても重ならない）。画像は「アップロード → 行を入れる」の順、全部が終わってから `migrations` に終わりの印を付け、端末のデータは**印を確かめてから**消す。途中で止まったら、次に開いたとき続きから（端末の v1→v2 の移し替えと同じ考え方：`pendingMigration`） |
| D06 | 整合性 | 枚数・金額は 0 以上の整数（`check (count >= 0)`）、日付は `date` 型。内訳の合計（実物）≦ `chekiCount` は保存の関数で確かめる。画面だけでなくデータ層でも確かめる（端末の実装も `normalizeShots` で整える） |
| D07 | 画像の見せる範囲 | `cheki-images` バケットは非公開。パスは `<user_id>/<cheki_id>/full.webp` など、先頭を本人の ID にし、Storage の RLS で `auth.uid()` と先頭が同じときだけ読み書きできる。表示は署名つき URL（期限つき） |
| D08 | 画像の保存・削除 | 追加：画像を先にアップロード → 行を入れる。行を入れるのに失敗したら、アップロードした画像を消す（端末の実装と同じ）。消す：行を消したあとに画像を消す（画像の削除に失敗しても行は消えたまま。下の掃除で消す）。掃除：どの行からも使われていない画像を定期的に消す（関数をスケジュールで動かす）。「記録をすべて消す」は画像もすべて消す |
| D09 | 関係テーブル | 型が複数の ID を持つところは関係テーブルにする：`attendance_groups`・`attendance_members`・`attendance_cheki_shots`（＋`_members`）・`cheki_members`・`news_groups`・`news_members`・`feature_groups`・`group_prefectures` |
| D10 | 全国展開 | 地方は `regions`・`prefectures` の表。ニュース・特集・誕生日・名鑑の検索は「設定の地方」で絞る（`listNews({ regionId })` など）。グループに関係しないニュースはどの地方にも出す。複数の地方で活動するグループは、`group_prefectures` に入っている地方すべてに出す。地方を切り替えたら、前の地方の都道府県の指定は外す（検索語は残す） |
| D11 | RLS | 親のテーブルだけでなく、関係テーブル（`cheki_members`・`attendance_*`）も「親の行の `user_id` が本人のときだけ」読み書きできるようにする（`exists (select 1 from chekis where id = cheki_id and user_id = auth.uid())`）。名鑑・ニュースは読み取りだけ |
| D12 | キャッシュ | 名鑑の中身は 30 分を新しいとみなし、過ぎたら表示はそのままで引き直す（`FRESH_MS`）。引けなかったときは 2 秒から倍々に最長 1 分待って引き直す。署名つき URL は期限の 1 分前に引き直す。名鑑の更新を知らせる仕組み（版の番号）を作ったら `DirectoryCache.invalidate()` を呼ぶ |

- 地域は `regions` `prefectures` を表にして、名鑑の各テーブルに `prefecture_id` を持たせる（全国展開のとき地方を足すだけでよい）。画面は「東海」と直接書かず、設定の `regionId` から引く（`src/app/region.ts`）。
- 日付は `date` 型、金額は `integer`（円）。
- 入力の途中の内容（下書き）は端末だけに置く（7日で消える）。クラウドには送らない。
