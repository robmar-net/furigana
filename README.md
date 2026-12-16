# ふりがな

[English](README.en.md) · [MIT ライセンス](LICENSE)

**[furigana.html をダウンロード](https://github.com/robmar-net/furigana/releases/download/v0.1.0/furigana.html)**（約 89 MB） · [画面付きの入門](https://github.com/robmar-net/furigana/wiki/Quick-Start-ja) · [はてなブログで使う](https://github.com/robmar-net/furigana/wiki/Hatena-local-ja) · [配布情報](https://github.com/robmar-net/furigana/releases/tag/v0.1.0)

**`furigana.html` をダブルクリックして開きます。** 辞書を二つ内蔵した、日本語・英語対応のツールです。オフラインで使えます。記事を書く方にターミナル、アカウント、API キー、サーバーは不要です。

1. 記事の原文を保存します。はてなブログの「見たまま」では「HTML編集」、Markdown・はてな記法では「編集」から本文をコピーして貼り付け、編集形式を選びます。「例文を試す」から始めても構いません。
2. 「ふりがなを付ける」を押します。語を選んで、その箇所だけ読みを直せます。確認が必要な箇所を順に確認します。必要なら TXT ファイルを一つ使って AI に相談できます。
3. 「結果を見る」→「HTML をコピー」の順に押します。元の編集タブに戻してプレビューで確かめ、保存します。保存後にもう一度開き、タグが残っていることを確認するまで原文は保管してください。

後から直すときは、現在の本文で「既存の読みを直す」または「自動ルビを外す」を選びます。`furigana-auto` と判別できるものだけが対象です。印が消えたルビは保護します。公開 URL からは段落単位で取り込めます。

[使い方と復旧方法](docs/runbook-ja.md) · [使用したツールと辞書](docs/credits.md)

## 配布用ファイルを作る方へ

このリポジトリには自作のソースを収録しています。新しい作業用のコピーで Node.js（22 系なら 22.13 以上、または 24 以上）と npm を使います。

```sh
npm ci
npm run setup
node src/local/build.js
```

`out/furigana.html`（約 89 MB）だけを別のフォルダーに移しても起動できます。配布前に同梱の権利表記と再配布条件を確認してください。生成物や辞書は Git に登録しません。

## ホスティング版 · `legacy`

[従来の配信版の Wiki](https://github.com/robmar-net/furigana/wiki/Legacy) · [はてなブログへの設置手順](https://github.com/robmar-net/furigana/wiki/Hatena-ja)

ここからの手順と[画面見本](docs/guide-ja.md)は、サーバーで読みを配信する従来版向けです。既存の記事は配信設定を整理してから切り替えてください。[別のサイトで使う](docs/runbook-ja.md#port)

### 初回のみ

Node.js 22.13 以上の 22 系または 24 以上と npm が必要です。初回起動時に辞書を取得します。

```sh
git clone --branch legacy https://github.com/robmar-net/furigana.git
cd furigana
npm ci
npm start
```

ターミナルに表示された手元の URL を開きます。既定のブログは robmar.hatenablog.com です。別のブログを使うときは、手順書を参考に `site.local.json` を用意してください。ブログごとに作業フォルダーを分けます。旧版には提案が選択済みになる場合があるため、以前の校正結果を退避し、各記事を新たに校正してください。

### 記事ごとに

1. `npm start` で開き、URL または保存した HTML を指定します。内容と共有の可否を確かめます。
2. 依頼ファイルを一つ、普段の AI チャットに添付し、依頼文を貼り付けます。表示を英語にすると依頼文、ファイルの冒頭と末尾も英語になります。
3. 回答を開き、提案がゼロでも、表示された各項目を確認して選びます。修正がなくても校正結果の JSON を一つだけ `corrections/` に入れます。
4. 別のターミナルで `npm run build -- --base-url https://static.example.org/furigana/` の URL を配信先に置き換えて実行し、`dist/` の中身だけを配信します。表示されたタグをフッタに一度だけ追加し、スクリプトが変わったときに差し替えます。`workspace/` は校正結果と一緒に手元で保管します。

### 読みの比較

セットアップ後に `npm run test:corpus` を実行すると、短い例文 9 件の期待値と旧版・現行版の読みを比較できます。一致、要確認、見逃しを分けて表示します。

### 読むとき

準備済みの個別記事で「ふりがなを表示」を押すと、読みを表示できます。非表示にしても手書きのルビは残ります。読みには誤りがあり得ます。トップページや記事一覧にはボタンが出ません。

### 画面見本を試す

[preview](preview/) フォルダーを手元に保存し、`index.html` をブラウザーで開いてください。インストールは不要です。画面下の「確認例」で「昨日」の読みを選び、「読者の画面」でふりがなを切り替えてみてください。「澪」に著者が付けた読みは残ります。

作例「雨の駅」を使った見本です。URL の読み込み、ファイルの受け渡し、クリップボードへのコピー、AI への送信は行いません。

## 謝辞と利用について

日本語の文章に読みを付け、別の辞書で確かめることができたのは、[kuromoji.js](https://github.com/takuyaa/kuromoji.js)、[@patdx/kuromoji](https://www.npmjs.com/package/@patdx/kuromoji)、IPADIC、[Lindera](https://github.com/lindera/lindera)、[UniDic](https://clrd.ninjal.ac.jp/unidic/) を長年にわたって開発・整備してくださった皆さんのおかげです。心より感謝いたします。

こうした成果に支えられて、私たちも小さな道具を書いてみることにしました。お役に立つところがあれば、どうぞ自由にコピーして、ご自身のサイトに合わせてお使いください。再配布の際は著作権表示と [MIT ライセンス](LICENSE) を残してください。

外部のソフトウェアや辞書には、それぞれのライセンスが適用されます。このリポジトリには、外部のソースコードや辞書データ、実際のブログ記事を同梱しません。

© 2026 robmar / Robert Maron
