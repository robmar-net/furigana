# ふりがな

ブログ記事にふりがなを付け、読みを一か所ずつ直して、元の編集画面に貼り戻せます。

[English](README.en.md) · [MIT ライセンス](LICENSE)

**[オンラインで試す](https://robmar-net.github.io/furigana/)** · **[furigana.html をダウンロード](https://github.com/robmar-net/furigana/releases/latest/download/furigana.html)** (約 89 MB) · [SHA256SUMS](https://github.com/robmar-net/furigana/releases/latest/download/SHA256SUMS)

[画面付きの入門](https://github.com/robmar-net/furigana/wiki/Quick-Start-ja) · [はてなブログで使う](https://github.com/robmar-net/furigana/wiki/Hatena-local-ja) · [配布情報](https://github.com/robmar-net/furigana/releases/latest)

**未公開の原稿や機密情報を扱うときは、ダウンロードしたファイルの SHA-256 を確認してから開いてください。** 公開済みの文章や例文なら、オンラインで試せます。どちらも本文はブラウザー内で処理します。GitHub に伝わるのはページへのアクセスだけで、貼り付けた本文は送られません。オンライン版は次に開くまでに予告なく変わることがあります。オフラインで開けるのは保存したファイルだけです。

**「例文を試す」→「ふりがなを付ける」** の順に押すと、すぐに読みを確認できます。辞書を二つ内蔵し、日本語と英語に対応しています。記事を書く方にターミナル、アカウント、API キー、サーバーは不要です。[ダウンロードしたファイルの確認方法](docs/runbook-ja.md#保存したファイルを確認する)

1. 記事の原文を保存します。はてなブログの「見たまま」では「HTML編集」、Markdown・はてな記法では「編集」から本文をコピーして貼り付け、編集形式を選びます。「例文を試す」から始めても構いません。
2. 「ふりがなを付ける」を押します。地名や「辛い」などに複数の読みがあれば、候補を選ぶか、ひらがなで入力してその箇所だけ直せます。確認が必要な箇所を順に確認します。必要なら TXT ファイルを一つ使って AI に相談できます。
3. 「結果を見る」→「HTML をコピー」の順に押します。元の編集タブに戻してプレビューで確かめ、保存します。保存後にもう一度開き、タグが残っていることを確認するまで原文は保管してください。

後から直すときは、現在の本文で「既存の読みを直す」または「自動ルビを外す」を選びます。`furigana-auto` と判別できるものだけが対象です。印が消えたルビは保護します。公開 URL からは段落単位で取り込めます。

**途中で休むときは**、読みの確認画面で「確認ファイルを保存」を押します。同じ版の「確認ファイルを開く」で `furigana-private-review.json` を選ぶと再開できます。原稿全体が暗号化されずに入っています。手元で保管し、AI に渡すのは任意の依頼用 TXT だけにしてください。

**AI に渡す前に**　旧版では、はてな記法の `>|` と `|<` で囲んだ内容が依頼用 TXT に含まれることがあります。旧版で作った依頼は共有せず、v0.1.1 以降で原文を開き、記法を選んで作り直してください。

[使い方と復旧方法](docs/runbook-ja.md) · [使用したツールと辞書](docs/credits.md)

## 配布用ファイルを作る方へ

このリポジトリには自作のソースを収録しています。新しい作業用のコピーで Node.js（22 系なら 22.13 以上、または 24 以上）と npm を使います。

```sh
npm ci
npm run setup
node src/local/build.js
```

`out/furigana.html`（約 89 MB）だけを別のフォルダーに移しても起動できます。配布前に同梱の権利表記と再配布条件を確認してください。生成物や辞書は Git に登録しません。 ビルド時に検証用の `out/SHA256SUMS` も作成します。

## ホスティング版 · `legacy`

[従来の配信版の Wiki](https://github.com/robmar-net/furigana/wiki/Legacy) · [はてなブログへの設置手順](https://github.com/robmar-net/furigana/wiki/Hatena-ja)

## 謝辞と利用について

日本語の文章に読みを付け、別の辞書で確かめることができたのは、[kuromoji.js](https://github.com/takuyaa/kuromoji.js)、[@patdx/kuromoji](https://www.npmjs.com/package/@patdx/kuromoji)、IPADIC、[Lindera](https://github.com/lindera/lindera)、[UniDic](https://clrd.ninjal.ac.jp/unidic/) を長年にわたって開発・整備してくださった皆さんのおかげです。心より感謝いたします。

こうした成果に支えられて、私たちも小さな道具を書いてみることにしました。お役に立つところがあれば、どうぞ自由にコピーして、ご自身のサイトに合わせてお使いください。再配布の際は著作権表示と [MIT ライセンス](LICENSE) を残してください。

外部のソフトウェアや辞書には、それぞれのライセンスが適用されます。このリポジトリには、外部のソースコードや辞書データ、実際のブログ記事を同梱しません。

© 2026 robmar / Robert Maron
