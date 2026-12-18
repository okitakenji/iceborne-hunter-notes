# Iceborne Hunter Notes v24 更新手順

無料の範囲で、以下をまとめて更新しました。

1. **Supabase 自動停止対策（keep-alive）** — GitHub Actions が1日3回、共有DBへ軽い読み取りクエリを投げます
2. **変更履歴** — 誰がいつ、どのハンターの何を変更したかを記録・表示（要SQL実行）
3. **写真タイトル表示** — 思い出画像は添付した人ではなくタイトル（ひとこと）をメイン表示
4. **検索バー固定** — 画面上部に固定（sticky）し、スクロールしても消えません
5. **OCR精度改善** — 旧Tesseract方式のまま、前処理とDB照合を改善

## 手順

### 1. 変更履歴のSQLを実行する（1回だけ）

1. Supabase ダッシュボード → SQL Editor を開く
   （https://supabase.com/dashboard/project/cxksmeunzabvjeneuvol）
2. ZIP内の `SETUP_HISTORY_v24.sql` の中身を貼って実行する
3. 「Success」系の表示が出ればOK。既存データは消えません

※ SQLを実行しなくても登録・検索・画像は今まで通り使えます。
その場合「変更履歴」欄には未設定の案内が表示されます。

### 2. ファイルをGitHubへアップロードする

1. ZIPを解凍する
2. https://github.com/okitakenji/iceborne-hunter-notes/upload/main を開く
3. 解凍した中身をリポジトリのルートへアップロードし、同名ファイルを上書きする
4. **Commit changes を必ず押す**

注意: `.github/workflows/supabase-keepalive.yml` はフォルダ構造が大事です。
Webアップロードで `.github` フォルダが入らなかった場合は、
リポジトリ画面の「Add file → Create new file」で
ファイル名に `.github/workflows/supabase-keepalive.yml` と入力し、
ZIP内の同ファイルの中身を貼ってコミットしてください。

### 3. keep-alive を確認する

1. GitHub リポジトリの **Actions** タブを開く
2. 「Supabase keep-alive」が表示されているか確認する
   （初めての場合はワークフローの有効化を求められることがあります）
3. 「Run workflow」から手動で1回実行し、緑のチェック（成功）になるか確認する
4. 以後は日本時間 9:17 / 17:17 / 翌1:17 の1日3回、自動で実行されます

すでに Supabase プロジェクトが一時停止されている場合は、
先に Supabase ダッシュボードで復旧（Restore / Unpause）してください。
停止したままだと keep-alive のクエリは失敗します。

### 4. アプリで確認する

- https://okitakenji.github.io/iceborne-hunter-notes/?v=24 を開く
- 検索バーが上部に固定され、スクロールしても残るか
- ハンター名をタップ → 画像一覧でタイトルが大きく表示されるか
- 下部の「変更履歴」に履歴が表示されるか
  （「あなたの名前（履歴用）」を入れておくと、その名前で履歴に残ります。
  入れていない場合は報告者名が使われます）
- 画像から登録（scan.html?v=24）でOCR候補の出方が変わっていないか／良くなったか

## 注意点

- **keep-alive は停止回避の保証ではありません。** Supabase 無料プランの
  一時停止は「利用が少ない」ことが条件で、定期的なAPIアクセスは
  その対策として一般的に使われますが、仕様変更で効かなくなる可能性はあります。
  停止・削除の通知が来たら、まずダッシュボードで状態を確認してください。
- **GitHub の公開リポジトリでは、60日間活動がないとスケジュール実行が
  自動で無効化されます。** Actions タブで無効化されていたら再有効化してください。
  たまに何かコミットがあると、その心配は減ります。
- keep-alive で使うキーは、フロントエンドに元々入っている公開用
  Publishable Key です。秘密鍵（Service Role Key）はどこにも入れていません。
- 変更履歴は「ログインなし」構成のため、名前は自己申告です。
  「あなたの名前（履歴用）」に入れた名前（なければ報告者名）が記録されます。
- OCRは旧Tesseract方式のままです（AI OCRには戻していません）。
  前処理（余白・拡大率・二値化）と、0/O・1/l など紛らわしい文字の
  DB照合を改善しましたが、実機（iPhone Safari）での精度は未確認です。
  登録前に切り抜き画像で名前・IDを確認する運用は今まで通りです。
- 画像は元ファイルのままアップロード（30MB上限）・原寸表示を維持しています。
- 既存データの削除・テーブル再作成は一切していません。
  SQLは列とテーブルの追加のみです。

## 変更ファイル一覧

- `index.html` — 検索バー固定、変更履歴表示、操作者名の送信
- `scan.html` — OCR前処理改善、紛らわしい文字の照合、報告者名の記憶
- `hunter-images.html` — タイトルメイン表示
- `changelog.html` — v1.18（app v24）追記
- `sw.js` — キャッシュ名 `hunter-notes-v24`
- `SETUP_HISTORY_v24.sql` — 新規（要SQL実行）
- `.github/workflows/supabase-keepalive.yml` — 新規（keep-alive）
- `README_v24.md` — このファイル
- その他（アイコン、manifest、SETUP_IMAGES.sql 等）は v23 のまま
