# 開発者・保守向け手順

[English](maintainer-en.md) · [プロジェクト](../README.md) · [著者向け手順書](runbook-ja.md) · [使用したツールと辞書](credits.md) · [セキュリティポリシー](../SECURITY.md)

この文書は、単一ファイル版 `furigana.html` のビルド、テスト、リリース、GitHub Pages の切り戻し、およびブランチ運用をまとめた保守担当者向けの手順書です。記事にふりがなを付ける著者は Node.js を必要としません（[著者向け手順書](runbook-ja.md)を参照してください）。

## ローカルビルド

新しい作業用コピーで Node.js（22 系なら 22.13 以上、または 24 以上）と npm を使用します。Node.js はビルドとテスト専用です。

```sh
npm ci
npm run build
```

- `npm run build` は [src/local/assets.js](../src/local/assets.js) で `@patdx/kuromoji` 同梱の MeCab-IPADIC 12 ファイルを SHA-256 検証し、本番依存 4 パッケージ（`@patdx/kuromoji`・`fflate`・`parse5`・`entities`、WebAssembly 不使用）と `connect-src 'none'` CSP を備えた単一 HTML `out/furigana.html`（約 24 MB、上限 26 MiB）と `out/SHA256SUMS` を生成します。出力先を変える場合は `npm run build -- --out <dir>` を使います。
- 確認後、エディターの実行に必要なのは `out/furigana.html` 一つです。配布前に `out/` で `shasum -a 256 -c SHA256SUMS`（Linux では `sha256sum -c SHA256SUMS`）を実行し、同梱の権利表記とオフライン動作を確認してください。
- `out/` や `workspace/` の生成物・辞書ファイルは Git に登録しません。

## テストとブラウザー確認

変更内容に応じて次のコマンドを実行します。

```sh
npm audit --omit=dev --audit-level=high
npm test
npm run test:corpus
npm run build
npm run test:browser
npm run test:clean
```

- `npm audit --omit=dev --audit-level=high`: 本番依存 4 パッケージの脆弱性を確認します。
- `npm test`: Node.js の単体・結合テスト（`test/*.test.js`）を実行します。
- `npm run test:corpus`: IPADIC の読みコーパスと回帰確認を実行します。
- `npm run test:browser`: 複数のブラウザーテストが `out/furigana.html` を直接読み込むため、**必ず先に `npm run build` を実行してから** `npm run test:browser` を実行してください。Chrome を用意し、WebKit は `npx playwright install webkit` で導入します。必要に応じて `CHROMIUM_EXECUTABLE`、`WEBKIT_EXECUTABLE` で互換性のある実行ファイルを指定できます。
- `npm run test:clean`: 追跡対象ファイルだけを使って別ディレクトリで `npm ci`、`npm run build` と検証（ローカルファイルの 0 通信・0 ストレージ確認を含む）を再現します（`npm ci` とブラウザーが必要です）。

マイ辞書は、ビルド後に `node test/local-dictionary.browser.js` で個別に確認できます。`npm run test:browser` にも含まれます。架空の語で TXT の読み込みと再保存、例外の選択、記事と辞書を別々に保存できることを確認します。個人の辞書は Git にも配布ファイルにも含めません。

## 自動リリースと GitHub Pages 公開（`vX.Y.Z` タグ）

1. テスト済みの `main` コミットで `package.json` と `package-lock.json` の版番号をそろえ、コミットしてプッシュします。タグを作成してプッシュする前に、そのコミットで `CI` ワークフローがすべて成功したことを確認してください。
2. 対応する SemVer タグを作成してプッシュします。

```sh
git tag vX.Y.Z
git push origin vX.Y.Z
```

3. [Publish editor to Pages](https://github.com/robmar-net/furigana/actions/workflows/pages.yml)（[`.github/workflows/pages.yml`](../.github/workflows/pages.yml)）の 4 ジョブ構成が自動で実行されます。**Settings → Pages** の公開元は **GitHub Actions** のまま維持し、**Settings → Environments → `github-pages` → Deployment branches and tags** で `main` と `v*.*.*` タグの両方を許可してください。
   - **`build`**（`contents: read`）: タグ形式（`vX.Y.Z`）、`package.json`・`package-lock.json` の版番号一致、対象コミットが `main` の履歴上にあること、同名リリースが未作成であることを確認します。続いて `npm audit --omit=dev --audit-level=high`、`npm test`、`npm run test:corpus` を実行し、2 回ビルドした `furigana.html` と `SHA256SUMS` のバイト一致・ハッシュ・埋め込み版番号を検証します。
   - **`release`**（`contents: write`）: リポジトリのチェックアウトや npm を実行しない分離環境で、検証済み成果物だけを再度照合し、`furigana.html` と `SHA256SUMS` を同時に添付した GitHub Release を作成します。**GitHub Immutable Releases** と互換性があり、リリース作成に失敗した場合は `deploy` へ進みません。
   - **`deploy`**（`pages: write`・`id-token: write`、`github-pages` 環境）: エディターの `index.html` と開発ノートの `how-furigana-reads/index.html`、`how-furigana-reads/monaka.webp` を GitHub Pages へ公開し、各ファイルを `curl -fsSL --compressed` で取得して SHA-256 を照合します。`release` が成功して不変の GitHub Release が作成された後に `deploy` が失敗した場合は、**Re-run all jobs**（既存リリースの検出で失敗します）ではなく **Re-run failed jobs** を使うか、`main` で同じタグを指定して `workflow_dispatch` を実行してください。公開後検証が失敗した場合は、すでにサイトが更新されている可能性があるため直ちに原因を調査してください。
4. 完了後、新しいタブで [GitHub Pages](https://robmar-net.github.io/furigana/) を開いて版番号を確認し、空のフォルダーで次のコマンド（`tag` を公開版に差し替え）を実行して完全一致を確かめます。パソコンとスマートフォンで例文、原稿貼り付け、結果欄の直接編集、結果コピーも確認します。

```sh
tag=v0.5.0
gh release download "$tag" -R robmar-net/furigana -p furigana.html -p SHA256SUMS
shasum -a 256 -c SHA256SUMS
curl -fsSL --compressed https://robmar-net.github.io/furigana/ -o pages.html
shasum -a 256 pages.html
cmp furigana.html pages.html
```

GitHub Pages は `robmar-net.github.io` 配下の他サイトとオリジンを共有します。本ツールはブラウザーに原稿や設定を永続保存しません。永続ストレージを追加する場合は、事前にオリジン分離を再評価してください。

## GitHub Pages の切り戻し（`workflow_dispatch`）

Pages の表示だけを過去の公開版へ戻す場合は、[Publish editor to Pages](https://github.com/robmar-net/furigana/actions/workflows/pages.yml) で **Run workflow** を選び、ブランチに `main` を指定して `tag` に既存の公開済みリリースタグ（`SHA256SUMS` と版番号表示を備えた `v0.2.1` 以降）を入力します。

- [開発ノート](https://robmar-net.github.io/furigana/how-furigana-reads/)は、タグでの公開時にはそのタグ、手動実行時には選択した `main` のコミットにある [HTML](how-furigana-reads/index.html) と[挿絵](how-furigana-reads/monaka.webp)を使います。過去のエディターに切り戻しても開発ノートは残ります。
- 開発ノートだけを更新する場合は、現在の Pages のエディターと同じ SHA-256 の公開済みタグを確認し、そのタグで上記の手動実行を行います。新しいリリースは不要です。
- `verify-rollback` ジョブが下書き・プレリリースを除く公開済み GitHub Release の成果物と SHA-256・埋め込み版番号を照合してから `deploy` へ引き継ぎます。
- 切り戻しで変わるのは GitHub Pages のみです。`releases/latest` のダウンロード先は変わりません。
- 完了後は、指定したタグで上記の `gh release download`、`curl -fsSL --compressed`、`cmp` による手動確認を繰り返してください。

## ブランチ運用（`main` と `legacy`）

- **`main`**: 単一ファイル版（`furigana.html`）、GitHub Pages、`vX.Y.Z` タグ、および GitHub Releases の開発・保守専用です。
- **`legacy`**: 従来のホスティング版を凍結保存したスナップショット（`249a906`）です。ホスティング版に重大なセキュリティ修正が必要な場合のみ `legacy` ブランチで修正・検証し、注釈付きタグ `legacy-vX.Y.Z` を Git の **Tags** として公開します。GitHub Releases と `vX.Y.Z` タグは単一ファイル版および Pages 専用のため、`legacy` 向けには使用しません。詳細は [セキュリティポリシー](../SECURITY.md) を参照してください。

© 2026 robmar / Robert Maron · [MIT](../LICENSE)
