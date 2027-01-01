# ふりがな

**まとめて振って、一語ずつ直せる。書き手のためのふりがなツール。**

[English](README.en.md) · [MIT ライセンス](LICENSE)

**[オンラインで試す](https://robmar-net.github.io/furigana/)** · **[furigana.html をダウンロード](https://github.com/robmar-net/furigana/releases/latest/download/furigana.html)** (約 24 MB) · [SHA256SUMS](https://github.com/robmar-net/furigana/releases/latest/download/SHA256SUMS)

[画面付きの入門](https://github.com/robmar-net/furigana/wiki/Quick-Start-ja) · [はてなブログで使う](https://github.com/robmar-net/furigana/wiki/Hatena-local-ja) · [配布情報](https://github.com/robmar-net/furigana/releases/latest)

「会議の最中に、最中を食べた。」なら、最初の「最中」は「さいちゅう」のまま、二つ目だけを「もなか」に直せます。

校正した本文は、元のブログの編集画面に貼り戻せます。あとから自動ルビを外しても、書き手がもともと振っていたルビは残ります。

[二つの「最中」を読み比べる](https://robmar-net.github.io/furigana/how-furigana-reads/#compare) · [開発ノートを読む](https://robmar-net.github.io/furigana/how-furigana-reads/)

**未公開の原稿や機密情報を扱うときは、ダウンロードしたファイルの SHA-256 を確認してから開いてください。** 公開済みの文章や例文なら、オンラインで試せます。どちらも本文はブラウザー内で処理します。GitHub に伝わるのはページへのアクセスだけで、貼り付けた本文は送られません。ダウンロードしたファイルはネットワーク通信を行わず、オフラインでも開けます。オンライン版は次に開くまでに予告なく変わることがあります。

**「例文を試す」→「ふりがなを付ける」** の順に押すと、モーダル画面のない 1 画面エディターですぐに読みを確認できます。MeCab-IPADIC 辞書を内蔵し（WebAssembly なし・本番依存 4 パッケージ）、日本語と英語に対応しています（ブラウザーの第一言語が日本語なら日本語で開き、上部のボタンで切り替えられます）。記事を書く方にターミナル、アカウント、API キー、サーバーは不要です。[ダウンロードしたファイルの確認方法](docs/runbook-ja.md#保存したファイルを確認する)

1. 記事の原文を保存します。はてなブログの「見たまま」では「HTML編集」、Markdown・はてな記法では「編集」から本文をコピーして貼り付けます（Markdown やはてな記法の記号があれば編集形式が自動で切り替わります。手動でも選べます）。「例文を試す」から始めても構いません。
2. 「ふりがなを付ける」を押します。自動で要確認になるのは読み不明の語・数や助数詞・手動ルビ直後の語だけで、「市場」「上手」「角」「空」「方」のような複数の読みを持つ一般語や固有名詞には警告なしで辞書の既定の読みが入ります。プレビューを通読して語を選びひらがなで直すか、依頼文をコピーして AI チャットで文脈依存の読みを確認してください（長文向けの TXT 保存も選べます）。
3. 画面下の結果欄はそのまま直接編集でき、確認途中でも「結果をコピー」で取り出せます。元の編集タブに戻してプレビューで確かめ、保存します。保存後にもう一度開き、タグが残っていることを確認するまで原文は保管してください。

後から自動ルビを外すときは、現在の本文を貼り付けて「自動ルビを外す」を選びます。`furigana-auto` と判別できるものだけが対象で、印のない手動ルビは保護します。

**途中で休むときは**、現在の結果をコピーしてはてなブログの下書きに保存しておきます。ブラウザーへの自動保存や専用の中断ファイルは持たないため、次回は保存した下書きをもう一度貼り付けて続きから確認・編集してください。

[使い方と復旧方法](docs/runbook-ja.md) · [使用したツールと辞書](docs/credits.md)

## 配布用ファイルを作る方へ

このリポジトリには自作のソースを収録しています。新しい作業用のコピーで Node.js（22 系なら 22.13 以上、または 24 以上）と npm を使います。

```sh
npm ci
npm run build
```

`out/furigana.html`（約 24 MB・MeCab-IPADIC 内蔵、WebAssembly 不使用、本番 npm 4 パッケージ）だけを別のフォルダーに移しても起動できます。配布前に同梱の権利表記と再配布条件を確認してください。生成物や辞書は Git に登録しません。ビルド時に検証用の `out/SHA256SUMS` も作成します。テスト、自動リリース、GitHub Pages の切り戻し手順は[開発者・保守向け手順](docs/maintainer-ja.md)をご覧ください。

## ホスティング版 · `legacy`

[従来の配信版の Wiki](https://github.com/robmar-net/furigana/wiki/Legacy) · [はてなブログへの設置手順](https://github.com/robmar-net/furigana/wiki/Hatena-ja)

## 謝辞と利用について

日本語の文章に読みを付けることができたのは、元となった [kuromoji.js](https://github.com/takuyaa/kuromoji.js) とそれを引き継ぐ [@patdx/kuromoji](https://www.npmjs.com/package/@patdx/kuromoji)、そして MeCab-IPADIC を長年にわたって開発・整備してくださった皆さんのおかげです。心より感謝いたします。

こうした成果に支えられて、私たちも小さな道具を書いてみることにしました。お役に立つところがあれば、どうぞ自由にコピーして、ご自身のサイトに合わせてお使いください。再配布の際は著作権表示と [MIT ライセンス](LICENSE) を残してください。

外部のソフトウェアや辞書には、それぞれのライセンスが適用されます。このリポジトリには、外部のソースコードや辞書データ、実際のブログ記事を同梱しません。

© 2026 robmar / Robert Maron
