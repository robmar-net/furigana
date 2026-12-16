# 使用したツールと辞書 · Credits

[日本語の手順書](runbook-ja.md) · [English guide](runbook-en.md)

単一ファイル版に同梱した素材の権利表記は「ライセンスと謝辞」で確認できます。以下の一覧には開発用・配信用のツールも含まれます。

Open **Credits and licenses** in `furigana.html` for the notices included in the download. The table below also lists development and hosted tools.

日々の作業を支えてくださる開発者、辞書の編纂者、保守に携わる皆さんに深く感謝します。
We are grateful to the developers, lexicographers and maintainers whose work makes this possible.

| ソフトウェア・辞書 / Project | 役割 / Contribution | 利用条件 / Terms |
| --- | --- | --- |
| [@patdx/kuromoji 1.0.4](https://github.com/patdx/kuromoji.js) | 最初の形態素解析 / Initial segmentation and readings | [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0) |
| [kuromoji 0.1.2](https://github.com/takuyaa/kuromoji.js) | IPADIC の辞書ファイル / Local dictionary files | [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0) for software |
| MeCab-IPADIC 2.7.0-20070801 | 最初の読みの辞書 / Initial lexicon | [NAIST, Nara Institute of Science and Technology, notice and conditions](https://github.com/takuyaa/kuromoji.js/blob/master/NOTICE.md) |
| [lindera-wasm 7.4.2](https://github.com/lindera/lindera/tree/v7.4.2/lindera-wasm) | 別系統の解析 / Independent comparison | [MIT](https://github.com/lindera/lindera/blob/v7.4.2/lindera-wasm/LICENSE) |
| [Lindera UniDic 7.4.2](https://github.com/lindera/lindera/releases/tag/v7.4.2) · UniDic 2.1.2 | 読みの照合 / Comparison lexicon | UniDic Consortium, [BSD option](https://clrd.ninjal.ac.jp/unidic/copying/BSD), see the installed archive’s `lindera-unidic/NOTICE.txt` |
| [fflate 0.8.3](https://github.com/101arrowz/fflate) | 辞書の展開 / Archive decompression | MIT |
| [ipaddr.js 2.2.0](https://github.com/whitequark/ipaddr.js) | 接続先の確認 / IP address checks | MIT |
| [jsdom 28.1.0](https://github.com/jsdom/jsdom) | 記事の HTML の解析 / Article parsing | MIT |
| [parse5 8.1.1](https://github.com/inikulin/parse5) | 元の位置を保つ HTML 解析 / HTML source locations | MIT |
| [entities 9.0.0](https://github.com/fb55/entities) | 文字参照の処理 / Character references in parse5 | BSD-2-Clause |
| [esbuild 0.28.2](https://github.com/evanw/esbuild) | 開発用の単一ファイル生成 / Maintainer bundling only | MIT |
| [playwright 1.66.0](https://github.com/microsoft/playwright) | 開発用のブラウザーテスト / Browser testing only | Apache 2.0 |

[Node.js](https://nodejs.org/) と [npm](https://www.npmjs.com/) を使用します。バージョンと取得元は [package-lock.json](../package-lock.json) と [辞書の定義](../src/assets.js) で確認できます。外部の実装や辞書は各提供元から手元に取得します。再配布する場合は各提供元の利用条件に従い、必要な著作権表示・ライセンス・免責事項を保持してください。

The lockfile pins npm packages and the asset manifest identifies the verified dictionary archive. Dependencies and dictionaries are installed locally. If redistributing them, follow their separate terms and retain their required copyright notices, licenses and disclaimers. The reader runs without those packages. Keep the text, prompts, replies and dictionary archives out of the public folder. Confirm your rights to the article and the applicable chat service terms.

このプロジェクト独自のコードと文書 / Original project code and documentation

Copyright (c) 2026 robmar / Robert Maron · [MIT](../LICENSE)
