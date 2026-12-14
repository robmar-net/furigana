# Furigana

[日本語](README.md) · [MIT license](LICENSE)

In 駅へ行った (“went to the station”), 行った is read *itta*. In 調査を行った (“conducted a survey”), it is read *okonatta*. Furigana is a project to help authors check readings in context and let readers turn pronunciation guides on when they need them.

**In development.** There is no installable release yet.

## Intended workflow

1. Choose one article locally and prepare a text file with suggested readings.
2. Check that you can share the text. Attach the file to your usual AI chat with a short prompt asking it to raise only the points that need your judgment.
3. Open its reply in the local tool, resolve flagged readings and save one corrections file. The same step works when there are no edits.
4. Generate the data that the reader needs from the approved corrections and the saved article. Leave the published text intact.

The first target is individual Hatena Blog posts. Visitors will be able to switch furigana on or off. Home and archive pages will stay unchanged. The review screen, prompt and file instructions will be available in Japanese and English.

## Thanks and reuse

We could compare Japanese readings in context thanks to the people who build and maintain [kuromoji.js](https://github.com/takuyaa/kuromoji.js), [@patdx/kuromoji](https://www.npmjs.com/package/@patdx/kuromoji), IPADIC, [Lindera](https://github.com/lindera/lindera) and [UniDic](https://clrd.ninjal.ac.jp/unidic/). We are grateful for the care and years of work behind these tools and dictionaries.

Their work encouraged us to write a small tool of our own. If any part is useful to you, please copy it and adapt it to your site. Keep the copyright and [MIT license](LICENSE) notices with any copies you share.

External software and dictionaries retain their own licenses. This repository excludes third-party source files, dictionary data and real blog articles.

© 2026 robmar / Robert Maron
