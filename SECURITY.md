# セキュリティポリシー · Security policy

## 脆弱性を見つけたら

[GitHub で非公開の報告を作成する](https://github.com/robmar-net/furigana/security/advisories/new)（Security → Report a vulnerability）。日本語・英語のどちらでも構いません。公開 Issue での報告はお控えください。

対象の版またはコミット、ブラウザーまたは Node.js の版、影響、再現手順をお知らせください。例には架空の短文を使い、未公開の原稿、確認ファイル、チャットの内容、認証情報は添付しないでください。

- **対象**　[最新の正式版](https://github.com/robmar-net/furigana/releases/latest)と `main`、配信版は `legacy` の最新コミットが対象です。旧版への個別の修正は行いません。
- **単一ファイル版**　未公開の原稿には、ダウンロードして同じ版の `SHA256SUMS` と照合したローカルの `furigana.html` をお使いください。読みの処理はブラウザー内で行い、原稿の自動保存や自動送信、および `localStorage`・`sessionStorage`・Cookie への保存は行いません。Pages を開くと GitHub に、公開 URL の取得時には指定したブログに接続します。確認用 JSON には非表示部分を含む原稿全体が暗号化されずに入ります。出力には `<script>` を含む元の HTML が残ります。信頼できる原稿とご自身の保存ファイルだけをお使いください。
- **CSP と GitHub Pages**　単一ファイル HTML で完結させるため、CSP では `script-src`・`style-src` に `'unsafe-inline'` を、Web Worker 内の解析エンジンのため `'wasm-unsafe-eval'` と `worker-src blob:` を許可しています。`connect-src` は任意の公開 URL 取得用にはてなブログのドメインのみに限定し、`default-src 'none'`・`base-uri 'none'`・`form-action 'none'` を設定しています。GitHub Pages 版は同じアカウント配下の他サイトと共有されるオリジン `https://robmar-net.github.io` で配信されるため、未公開の原稿には必ず `SHA256SUMS` で検証したローカルの `furigana.html` をお使いください。
- **配信版**　編集用サーバーは `127.0.0.1` で動作し、操作ごとに接続元とサーバー起動時に生成したトークンを検査します。記事の取得先を設定した HTTPS オリジンに限定し、名前解決の結果と転送先を検査します。本文、回答、トークンをアプリのログに出しません。作業用ファイルは非公開にし、外部には配信用の `dist/` だけを置いてください。
- **対象外**　利用者が手動で送った依頼用 TXT の外部サービスでの取り扱い、端末やブログ側の設定は各提供者にご相談ください。ツールが意図せず情報を含めたり送信したりする場合は、上記の窓口にお知らせください。

## Report a vulnerability privately

[Open a private report on GitHub](https://github.com/robmar-net/furigana/security/advisories/new) under **Security → Report a vulnerability**. Please keep details out of public issues. Reports in Japanese or English are welcome.

Include the release or commit, browser or Node.js version, impact and steps to reproduce using a short fictional example. Leave out drafts, review files, chat transcripts, tokens and credentials.

### Supported versions

Security fixes target `main` and the [latest stable editor](https://github.com/robmar-net/furigana/releases/latest). For the hosted edition, use the tip of `legacy`. Earlier releases receive no individual backports.

### Trust boundaries

- **Single-file editor.** For non-public drafts, download `furigana.html` and verify it against the matching `SHA256SUMS` before opening it locally. Review runs in the browser without automatic draft storage, automatic submission, or writes to `localStorage`, `sessionStorage`, or cookies. Opening Pages contacts GitHub. Choosing Public URL contacts the selected blog. A private review JSON contains the full unencrypted source, including hidden text. Use only your own saves and trusted input. The output preserves existing HTML, including `<script>` elements.
- **CSP and GitHub Pages.** Because the editor is a self-contained single HTML file, its Content Security Policy allows `'unsafe-inline'` for `script-src` and `style-src`, and allows `'wasm-unsafe-eval'` and `worker-src blob:` for the analysis engine in a Web Worker. `connect-src` is restricted to Hatena Blog domains for the optional Public URL import, alongside `default-src 'none'`, `base-uri 'none'`, and `form-action 'none'`. GitHub Pages serves this site under the shared origin `https://robmar-net.github.io` alongside other sites published from the same account, so for non-public drafts always use a locally downloaded `furigana.html` verified against `SHA256SUMS`.
- **Legacy edition.** The editor binds to `127.0.0.1`. API commands require the local origin and a token generated at server startup. Use a trusted device and keep the editor private. Imports are restricted to the configured HTTPS origin. The importer validates resolved addresses, connects to a checked address and repeats the checks on redirects. The application does not log article bodies, replies or tokens. Keep `workspace/`, `corrections/` and settings private. Only publish the built `dist/` contents.
- **External services.** You decide whether to share a request TXT. Handling by your chat provider, device security and blog configuration are outside this project's scope. Please report any unintended disclosure by Furigana itself, including unexpected content in a generated request.
