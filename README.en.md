# Furigana

[日本語](README.md) · [MIT license](LICENSE)

In 駅へ行った (“went to the station”), 行った is read *itta*. In 調査を行った (“conducted a survey”), it is read *okonatta*. Furigana is a project to help authors check readings in context and let readers turn pronunciation guides on when they need them.

[Illustrated guide](docs/guide-en.md) · [Set up Hatena and review posts](docs/runbook-en.md) · [Use another site](docs/runbook-en.md#port) · [Credits and versions](docs/credits.md)

## Once

Use Node.js 22.13 or later in the 22 series, or 24+, with npm. First launch downloads the dictionary.

```sh
git clone https://github.com/robmar-net/furigana.git
cd furigana
npm ci
npm start
```

Open the local address printed in the terminal. Select **English**. For a blog other than robmar.hatenablog.com, set your own origin in `site.local.json` as shown in the guide. Add [one script tag](examples/hatena-footer.html) to the shared footer after pointing it to your static host.

## For each post

1. Run `npm start`. Load a URL or saved HTML. Confirm the article and your permission to share it.
2. Attach one TXT file in your usual AI chat and paste the short prompt. Switching language also changes the prompt, file instructions and final note.
3. Open the reply, check the flagged readings and put just the approved JSON in `corrections/`, even if nothing changed.
4. Run `npm run build` from the project directory in a second terminal. Upload only the contents of `dist/`. Back up `workspace/` and your approved files privately.

## For readers

Choose **ふりがなを表示** on a prepared full post. Hiding readings preserves the author’s ruby. Automated readings may be wrong. Home and archive pages have no button.

## Try the screen preview

Save the [preview folder](preview/) locally and open `index.html` in your browser. Select **English**, then **Review** to choose a reading for 昨日. Open **Reader** and toggle furigana. The author's reading for 澪 stays visible.

The preview uses a short original story, 雨の駅. It simulates the workflow without reading URLs, opening or saving files, changing your clipboard or contacting a chat service.

## Thanks and reuse

We could compare Japanese readings in context thanks to the people who build and maintain [kuromoji.js](https://github.com/takuyaa/kuromoji.js), [@patdx/kuromoji](https://www.npmjs.com/package/@patdx/kuromoji), IPADIC, [Lindera](https://github.com/lindera/lindera) and [UniDic](https://clrd.ninjal.ac.jp/unidic/). We are grateful for the care and years of work behind these tools and dictionaries.

Their work encouraged us to write a small tool of our own. If any part is useful to you, please copy it and adapt it to your site. Keep the copyright and [MIT license](LICENSE) notices with any copies you share.

External software and dictionaries retain their own licenses. This repository excludes third-party source files, dictionary data and real blog articles.

© 2026 robmar / Robert Maron
