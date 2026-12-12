# Supabase への接続

現在の実装は [接続設定](../../../docs/接続設定.md) と `client.ts`、`supabase/migrations` を参照。認証、非公開の画像付き手動バックアップ、端末通知の登録、掲載申請と公開名鑑に接続する。以下は今後、記録ごとの同期に広げる場合の設計案。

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
| directory | `agencies` `groups` `group_prefectures` `group_former_names` `members` `member_affiliations` `member_former_names` `venues` | 運営が管理。利用者は読み取りだけ（RLS） |
| content | `news` `news_groups` `news_members` `features` `feature_groups` | 編集部が管理。読み取りだけ。掲載対象は関係テーブル（D09） |
| oshi | `oshi_entries` | `user_id` ごと。RLS で本人だけ |
| cheki | `chekis` `cheki_members` ＋ Storage の `cheki-images` バケット | `image_key`・`thumb_key` は Storage のパス（表示用の URL は持たない）。`included_yen`（記録のチェキ代に入れた額）を持つ |
| activity | `attendance_records` `attendance_groups` `attendance_members` `attendance_cheki_shots` `attendance_cheki_shot_members` `expenses` | `user_id` ごと |
| user | `profiles` `user_settings` `migrations` | 会員（プレミアム）かどうかは RevenueCat の権限 `premium` で見て、Supabase には持たない（2026/12/13 に有料会員を残すと決定）。`migrations` は端末からの移し替えの記録（D05） |

## 決めたデータの決まり

| データ | 決まり |
| --- | --- |
| メンバー | 人の ID（`members.id`）は移籍・改名・卒業でも変えない。所属は `member_affiliations`（`group_id`・`role`〔正規・兼任・研究生〕・`from`・`to`・`end_reason`〔卒業・移籍・解散〕）。`members.group_id` は代表の所属（表示用）。兼任の日の代表は「正規 → 兼任 → 研究生、同じなら始まりが早い順」（`groupsOn`）。所属の期間がわからない（`from`・`to` が空）ときは「いつでも当てはまる」とみなす。前の活動名は `member_former_names`（`until` はその名前を使った最後の日）。過去の記録・チェキは、その日の活動名（`nameOn`）と所属で出し、いまの名前を添える |
| グループ | 本拠地は `prefecture_id`。ほかによく活動する地域は `group_prefectures`。`status` は活動中・活動休止・解散。**解散・掲載終了でも ID は変えず、行も消さない**（過去の記録が参照するため） |
| チェキ | `image_key`（必須）・`thumb_key`（一覧用）。写っているメンバーは `cheki_members`（`member_id`・`position`〔写った順〕・`group_id`）。型では `Cheki.memberIds`（並び）と `Cheki.memberGroups`（メンバー → グループ）。**`group_id` は、撮った日に2つ以上のグループにいた人（兼任）だけ**に入れる（どちらとして撮ったかを利用者が選ぶ。選ばなければ、つないだ参戦記録の出演グループ → 撮った日の代表の所属）。ほかの人は `null` のままにして、名鑑の所属の記録から出す（名鑑の所属が直ったら、過去の表示もそれに合う）。撮った日の所属が名鑑からわからない（加入の前・記録のない時期）ときは、いまのグループを当時のものとして出さず「撮った日の所属はわかりません」と出す（`chekiMemberGroup`）。`chekis.group_id` は前の版との互換（1人目の人のグループ） |
| 参戦記録 | **推したメンバー（`attendance_members`）と、チェキに写ったメンバー（`attendance_cheki_shot_members`）は別の情報**。内訳には推していない人（対バンで気になった別のグループの人など。その日の出演グループのメンバー）も入れられ、推しを外しても手で入れた内訳は消えない。内訳の1行＝同じ顔ぶれで撮った実物の枚数（`count`）。**2人が写った1枚は実物1枚**、メンバーごとの延べにはそれぞれ1枚。**内訳の実物の合計 ≦ 撮影した枚数（`chekiCount`）**。足りない分は「メンバー未設定」。推したメンバーが1人なら、はじめは全部をその人の枚数にする（撮影した枚数を変えるとついていく。内訳を手で直したら、ついていくのをやめる）。前の版の「メンバーごとの延べ」で、合計が撮影した枚数を超えていて分け方がわからないものは `legacy_cheki_by_member` にそのまま残し、利用者が内訳を入れ直すまで画面に出す。出演グループは当時のまま `attendance_groups` に残す |
| 支出 | 集計のもとは「参戦記録の費用」「支出」「チェキの金額のうち、参戦記録のチェキ代に入っていない分」の3つ（`src/domain/aggregate.ts`）。**チェキ1枚ごとに、つないだ記録のチェキ代に入れた額（`included_yen`、0〜`price_yen`）を持つ**。集計では `price_yen − included_yen` だけを足す（記録につないでいないチェキは全額）。決まりは `planChekiMoney`：**つなぐ**とき、記録のチェキ代のうち、ほかのチェキに割り当てていない額がこの金額以上なら「もう入っている」、足りなければ「足す」が既定（同じ記録に2枚目・3枚目をつないでも1枚ずつ判断する。足さないときは入りきらない分を別に数え、集計から消えない）。**外す**とき、このチェキの分として入れた額だけ引くのが既定（関係のないチェキ代は引かない）。**つないだまま金額を変える**と、記録のチェキ代も同じだけ直すのが既定。つなぎ先か金額が変わったら、前の選択は使わず決まりどおりに戻す。前の版のデータ（`included_yen` が無い）は全額が入っているとみなす（集計は前と変わらない）。保存は、画面で見せた選択（`ChekiSaveOptions.money`）を、**保存の時点の最新のデータで**同じ決まりに通し、チェキと記録のチェキ代を1つのトランザクション（関数 RPC）で直す。記録を消すとチェキは残り、つながりと `included_yen` が外れて、その金額は支出（チェキ）として数える。手で入れる支出が同じ日の記録と重なりそうなら画面で注意する |
| 推し登録 | `unique(user_id, target_type, target_id)`。最推しは「メンバー1人」「グループ1組」まで（`unique(user_id, target_type) where level = 'main'` の部分一意インデックス）。**最推しの変更は1つのトランザクション**（前の最推しを「推し」に下げる → 新しい最推しを入れる）。関数（RPC）にまとめる |
| ユーザーデータ | すべて `user_id` を持ち、RLS で本人だけ。保存データには版（`schema`）を持ち、古い版は移し替え、新しい版・壊れたデータは上書きしない |

## 作るときの決まり（D01〜D12）

| 番号 | 項目 | 決まり |
| --- | --- | --- |
| D01 | ID | 主キーは `text`。名鑑の ID（`g1`・`m101` など）は運営が決めた文字列のまま。利用者の記録は端末で作った ID（`cheki_…` など）を**そのまま**使い、クラウドへ移すときも変えない（移し替えのやり直しで重ならないように）。新しく作るものは UUID の文字列。**利用者のテーブルの主キーは `(user_id, id)`**（別の人の端末で同じ ID ができても重ならない）。端末のデータを移すのは、その端末で最初にログインしたアカウントだけ：`migrations` に端末の ID と `user_id` を持ち、同じ端末のデータを別のアカウントへ移そうとしたら、黙って混ぜずに「どちらのアカウントに入れるか」を聞く。書き込みはいつも `user_id = auth.uid()` を確かめる |
| D02 | 履歴の保持 | 改名・移籍・解散のあとも、過去の記録は当時の情報を出す。名鑑側は履歴を消さない（`member_affiliations`・`member_former_names`・`group_former_names` は追記と訂正だけ）。活動名・グループ名は**始めた日と最後の日**（`from`・`until`）を持つ。所属がわからない期間は行を作らず、表示は「わかりません」（いまの所属で埋めない）。**名鑑の履歴を訂正したら、過去の表示も訂正に合う**（チェキ・参戦記録は ID だけを持ち、名前や所属を写して持たない）。例外は利用者が選んだもの（兼任の人の `cheki_members.group_id`、参戦記録の `attendance_groups`）で、訂正しても変えない |
| D03 | 削除 | 名鑑から掲載を終えても、利用者のチェキ・参戦記録・推し登録は残す。**掲載（`listed`：名鑑に出すか）と活動（`status`：活動中・休止・解散・卒業）は別の列**にする（解散したグループも掲載は続ける、掲載をやめても活動は続いている、の両方がある）。名鑑の行は消さない。外部キー：利用者の記録 → 名鑑は `on delete restrict`。利用者の記録どうし：参戦記録を消す → チェキは `record_id` を `null`、`included_yen` も `null` にして残す。関係テーブル（`attendance_*`・`cheki_members`）は `on delete cascade`。チェキを消す → Storage の画像も消す。**画像を消せなかったとき**は行は消えたまま、D08 の掃除で消す（失敗を「消しました」と言わない。端末の「すべて消す」は消せなかったことを知らせる）。**読めなかった元のデータの保管（バックアップ）があるあいだ**は、そのデータが使う画像を掃除しない（端末：`oshilog97:backups` の目録があるあいだは片付けを止め、利用者が「保管したデータを消す」を選んだら片付ける） |
| D04 | 同時の更新 | 行ごとに `updated_at` を持つ（型：`updatedAt`）。更新は「読んだときの `updated_at` と同じなら書く」（`UpdateOptions.ifUpdatedAt`。違えば `ConflictError`）。書くたびに `updated_at` は必ず前より新しくする。画面は「ほかの画面で先に変更されていました」と知らせ、入力途中の値は消さない。入力の途中（下書き）は、もとにした版を覚え、開き直したときに保存データが変わっていたら「保存した内容を使う／入力の途中を使う」を選んでもらう（`useDraft` の `conflict`）。最後に書いたほうを黙って勝たせない |
| D05 | クラウドへの移し替え | `migrations` に「端末の ID・`user_id`・始めた時刻・終わった時刻・移した件数」を持つ。行は D01 の ID のまま入れ、**同じ行がもうあれば `updated_at` が新しいほうを残す**（`on conflict (user_id, id) do update … where excluded.updated_at > 表.updated_at`。やり直しで、クラウドで先に直した内容を古い端末のデータで上書きしない）。画像は「アップロード → 行を入れる」の順、全部が終わってから `migrations` に終わりの印を付け、端末のデータは**印を確かめてから**消す。途中で止まったら、次に開いたとき続きから（端末の v1→v2 の移し替えと同じ：`pendingMigration`。最後に、移す画像が全部保管庫にあるかを確かめてから印を消す） |
| D06 | 整合性 | 枚数は 0〜9,999、金額は 0〜1,000万円の整数（`MAX_COUNT`・`MAX_YEN`。`check` 制約）、日付は `date` 型（実在する日だけ）。内訳の各行は1人以上・1枚以上、**内訳の実物の合計 ≦ `chekiCount`**、`included_yen ≦ price_yen`、支出の種類は決まった値だけ。参照する ID は外部キー（D09・D11）、同じものを2回入れない一意制約（推し登録・関係テーブル）。**画面だけでなくデータ層でも確かめる**：端末の実装は書き込みのたびに `src/domain/validate.ts` で確かめ、だめなら `ValidationError`（保存しない）。読み込みのときも行ごとに確かめ、読めない行・同じ ID の行は除いて元のデータを保管し「読み込めない記録が N 件ありました」と知らせる |
| D07 | 画像の見せる範囲 | `cheki-images` バケットは非公開。パスは `<user_id>/<cheki_id>/full.webp` など、先頭を本人の ID にし、Storage の RLS で `auth.uid()` と先頭が同じときだけ読み書きできる。表示は署名つき URL（期限つき） |
| D08 | 画像の保存・削除 | 追加：画像を先にアップロード → 行を入れる。行を入れるのに失敗したら、アップロードした画像を消す（端末の実装と同じ）。消す：行を消したあとに画像を消す。掃除：どの行からも使われていない画像を定期的に消す。ただし次のものは**消さない**：アップロードしてから 24 時間たっていないもの（行を入れる途中かもしれない）・移し替えの途中（`migrations` に終わりの印がない）の利用者のもの・保管（バックアップ）が残っている利用者のもの。端末も同じ考え方（書き込み途中の画像・移し替えの途中・保管があるあいだ・読み込みが正しく終わっていないときは片付けない：`canSweep`）。「記録をすべて消す」は画像もすべて消す（保管したデータの画像は残す） |
| D09 | 関係テーブル | 型が複数の ID を持つところは関係テーブルにする。各表の主キー・外部キー・一意・並び：`attendance_groups`（PK `(user_id, record_id, group_id)`・`position`）／`attendance_members`（PK `(user_id, record_id, member_id)`・`position`）／`attendance_cheki_shots`（PK `(user_id, shot_id)`・`record_id`・`count > 0`・`position`）／`attendance_cheki_shot_members`（PK `(user_id, shot_id, member_id)`・`position`。同じ記録で同じ顔ぶれの行は1つ：保存の関数でまとめる）／`cheki_members`（PK `(user_id, cheki_id, member_id)`・`position`・`group_id null`）／`news_groups`・`news_members`・`feature_groups`（PK は2つの ID）／`group_prefectures`（PK `(group_id, prefecture_id)`）。利用者の行 → 親は `(user_id, 親の id)` の複合外部キー・`on delete cascade`、名鑑への参照は `on delete restrict`。並びは `position`（0から）で持ち、読み出しは `order by position` |
| D10 | 全国展開 | 地方は `regions`・`prefectures` の表。ニュース・特集・誕生日・名鑑の検索は「設定の地方」で絞る（`listNews({ regionId })` など）。グループに関係しないニュースはどの地方にも出す。複数の地方で活動するグループは、`group_prefectures` に入っている地方すべてに出す。地方を切り替えたら、前の地方の都道府県の指定は外す（検索語は残す） |
| D11 | RLS | 親のテーブルだけでなく、関係テーブル（`cheki_members`・`attendance_*`）も「親の行の `user_id` が本人のときだけ」読み書きできるようにする。**利用者の行どうしの参照は `(user_id, id)` の複合外部キー**にする（例：`chekis (user_id, record_id) references attendance_records (user_id, id)`）。こうすると、別の人の参戦記録の ID を入れても外部キーで止まる（RLS だけに頼らない）。名鑑・ニュースは読み取りだけ |
| D12 | キャッシュ | 名鑑の中身は 30 分を新しいとみなし、過ぎたら表示はそのままで引き直す（`FRESH_MS`）。引けなかったときは 2 秒から倍々に最長 1 分待ち、待ち時間が過ぎたら自動で引き直す（画面の操作を待たない）。画面に戻ったとき（`visibilitychange`）も、待っているものはすぐ引き直し、30 分以上離れていたら名鑑とお知らせを読み直す。名鑑の一覧も、読み直しのときは件数と中身を最初から読む（「もっと見る」のときだけ続きを読む）。署名つき URL は期限の 1 分前に引き直し、失敗したら同じように待って引き直す（画面に「もう一度」）。**アカウントを切り替えたら `Repositories` を作り直す**（`RepositoryProvider` に新しい `repos` を渡す）：名鑑のキャッシュ・読み込みの札・画像の URL の覚え（`repos` ごと）はすべて新しくなり、前の人の中身を出さない。あわせて入力の途中（下書き）も消す（`clearAllDrafts`・`clearDraft`）。名鑑の更新を知らせる仕組み（版の番号）を作ったら `invalidate(['directory'])` を呼ぶ（共有キャッシュも古いことにする） |

- 地域は `regions` `prefectures` を表にして、名鑑の各テーブルに `prefecture_id` を持たせる（全国展開のとき地方を足すだけでよい）。画面は「東海」と直接書かず、設定の `regionId` から引く（`src/app/region.ts`）。
- 日付は `date` 型、金額は `integer`（円）。
- 入力の途中の内容（下書き）は端末だけに置く（7日で消える。画像も一緒に片付ける）。クラウドには送らない。チェキの追加の途中の画像は、世代つきのキーで全部入れ終えてから切り替える（途中で閉じても前の下書きが読める）。
