# Iceborne Hunter Notes v26 更新手順（閉じてても通知）

アプリを閉じている間も、誰かがハンターを登録・更新したり写真を追加したら
プッシュ通知が届くようにしました（Web Push、無料）。
アプリを開いている間の60秒チェックと画面上部のお知らせはそのままです。

仕組みはこの順番です。

1. 誰かが更新する → 変更履歴（hunter_history）に1行入る
2. Database Webhook が Edge Function「send-push」を呼ぶ
3. send-push が、通知を許可した全員の端末へプッシュ通知を送る

ほしけんがやる作業は下の5つです。スマホのブラウザでもできますが、
コードの貼り付けがあるので、できれば画面の大きい端末の方が楽です。
順番通りにやればOKです。途中で分からなくなったら画面の写真を送ってください。

---

## 1. SQLを実行する（1回だけ）

1. Supabase ダッシュボードを開く
   https://supabase.com/dashboard/project/cxksmeunzabvjeneuvol
2. 左メニューの「SQL Editor」→「New query」
3. `SETUP_PUSH_v26.sql` の中身を全部コピーして貼る
4. 右上の緑の「Run」を押す
5. 下に「Success. No rows returned」と出ればOK（既存データは消えません）

## 2. Edge Function「send-push」を作る

1. Supabase ダッシュボード左メニューの「Edge Functions」を開く
2. 「Deploy a new function」→「Via Editor」（ブラウザで書く方）を選ぶ
3. 関数名（Name）に `send-push` と入れる
4. 最初から入っているサンプルコードを全部消して、
   `supabase_edge_function_send-push.ts` の中身を全部貼る
5. 「Verify JWT」というスイッチ（鍵マークの設定）があれば **OFF** にする
   ※ Webhookはログインなしで呼んでくるので、ONのままだと通知が送れません
6. 「Deploy」を押して、完了表示が出るまで待つ

## 3. Secrets（鍵）を設定する

Edge Functionが使う鍵を4つ登録します。秘密鍵はここにだけ貼ります。
GitHubやチャットには貼らないでください。

1. Supabase ダッシュボード左メニューの「Edge Functions」→「Secrets」
   （見つからない場合は「Project Settings」→「Edge Functions」→「Secrets」）
2. 「Add new secret」で、名前と値を1つずつ登録する（合計4つ）

   | 名前 | 値 |
   |---|---|
   | `VAPID_PUBLIC_KEY` | 渡された `vapid-private-key.txt` の「VAPID_PUBLIC_KEY」の下の文字列 |
   | `VAPID_PRIVATE_KEY` | 同ファイルの「VAPID_PRIVATE_KEY」の下の文字列（秘密鍵） |
   | `VAPID_SUBJECT` | `mailto:hunter-notes@example.com`（自分のメールに変えてもOK） |
   | `SUPABASE_SERVICE_ROLE_KEY` | 下の手順でコピーする値 |

3. `SUPABASE_SERVICE_ROLE_KEY` の場所:
   - ダッシュボード左下の歯車「Project Settings」→「API Keys」
   - 「service_role」と書かれた行の目のアイコン／コピーボタンでコピーする
   - ※これは一番強い鍵です。Secrets以外（GitHub・チャット・アプリ）には
     絶対に貼らないでください

## 4. Database Webhookを作る

「変更履歴に新しい行が入ったら send-push を呼ぶ」設定です。

1. Supabase ダッシュボード左メニューの「Database」→「Webhooks」
2. 「Create a new hook」（または「Enable webhooks」を押してから作成）
3. 次のように入れる
   - Name（名前）: `send-push-on-history`（何でもOK）
   - Table（テーブル）: `hunter_history`
   - Events（イベント）: `Insert` だけにチェック
   - Type（種類）: `Supabase Edge Functions`
   - Edge Function: `send-push`
   - Method: `POST`（そのまま）
   - HTTP Headers / Params: 追加しなくてOK（そのまま）
4. 「Create webhook」／「Confirm」を押して保存する

## 5. ホーム画面のアプリから通知を許可する（端末ごと）

通知を受け取りたい人・端末ごとに1回ずつやります。

1. iPhoneのSafariでアプリを開く
   https://okitakenji.github.io/iceborne-hunter-notes/?v=26
2. まだホーム画面に追加していない場合:
   共有ボタン（四角に↑）→「ホーム画面に追加」→「追加」
3. **ホーム画面に追加したアイコンから**アプリを開く
   ※ Safariのタブのままではプッシュ通知は使えません（iOS 16.4以降が必要）
4. 一番下の「変更履歴」欄にある「閉じてても通知を受け取る」を押す
5. 「通知を許可しますか？」が出たら「許可」
6. ボタンが「閉じてても通知：ON」になれば完了

止めたくなったら同じ場所の「通知を解除」を押してください。

---

## 動作確認

1. 上の5まで終わったら、アプリを閉じる
2. 誰か（自分でもOK）がハンターを1件更新するか写真を追加する
3. 数秒〜数十秒で「○○さんが『△△』を更新しました」という通知が届けば成功
   ※ 自分の更新でも通知は届きます（仕様です）

届かないときの確認ポイント:

- ホーム画面のアイコンから開いて許可したか（Safariタブだと購読できません）
- iPhoneの設定 > 通知 > Hunter Notes で通知がONになっているか
- Edge Functions > send-push > Logs にエラーが出ていないか
  （「missing secrets」なら手順3の鍵が足りていません）
- Database > Webhooks に `send-push-on-history` があって有効か
- SQL（手順1）を実行したか（未実行だと購読の保存でエラーになります）

## 注意点

- 通知は無料の範囲で動きます（Supabase無料プラン＋Web Push）。
- 通知を受け取るには端末ごとの許可が必要です。メンバーにも手順5を
  やってもらってください（手順1〜4は管理者だけが1回やればOK）。
- 購読情報（push_subscriptions）はログインなし構成のため、公開用キーを
  持つ人なら読み書きできます。ただし端末の住所（endpoint）は長い
  ランダムなURLなので、知らない端末の購読は実質いじれません。
  通知の送信はVAPID秘密鍵を持つEdge Functionだけが行います。
- VAPID秘密鍵とservice_roleキーはGitHubに入っていません。
  `vapid-private-key.txt` は大事に保管し、誰にも送らないでください。
  もし漏れたら、鍵を作り直して手順3とアプリ側の公開鍵を差し替えます。
- 端末で通知を解除したりアプリを消したりすると、その購読は
  次回送信時に自動で掃除されます（410/404の購読を削除）。
- OCR（旧Tesseract方式）・削除操作無効・画像の原寸保存は変更なしです。

## 変更ファイル一覧

- `index.html` — 「閉じてても通知を受け取る／通知を解除」ボタン、購読処理、VAPID公開鍵
- `sw.js` — push受信で通知表示、タップでアプリを開く、キャッシュ `hunter-notes-v26`
- `SETUP_PUSH_v26.sql` — 新規（要SQL実行）
- `supabase_edge_function_send-push.ts` — 新規（Edge Functionに貼るコード）
- `changelog.html` — v1.20（app v26）追記
- `scan.html` / `hunter-images.html` — バージョン表示のみ v26
- `README_v26.md` — このファイル
