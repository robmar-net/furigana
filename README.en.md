# Furigana

[日本語](README.md) · [MIT license](LICENSE)

**[Download furigana.html](https://github.com/robmar-net/furigana/releases/download/v0.1.0/furigana.html)** (about 89 MB) · [Illustrated quick start](https://github.com/robmar-net/furigana/wiki/Quick-Start-en) · [Hatena Blog](https://github.com/robmar-net/furigana/wiki/Hatena-local-en) · [Release notes](https://github.com/robmar-net/furigana/releases/tag/v0.1.0)

**Open `furigana.html` in your browser.** The one-file edition runs offline in Japanese or English. It includes both dictionaries. The author needs no terminal, account, API key or hosting.

1. Choose **English**. Keep the original article. Paste its source from **HTML編集** in Hatena’s visual mode or **編集** in Markdown or はてな記法 mode. Select the matching format. To explore safely, choose **Try a sample**.
2. Select **Add furigana**. Choose any word to correct just that occurrence. Resolve the review queue. You can optionally ask AI using one TXT file.
3. Choose **View result → Copy HTML**. Paste back into the same editing tab, check the preview and save. Keep the original until you reopen the post and check the markup.

Return later with the current source and choose **Edit existing** or **Remove generated**. Only recognized `furigana-auto` readings belong to the tool. A missing class protects the annotation. A public URL is for selecting a single passage.

[Author guide and recovery](docs/runbook-en.md) · [Credits and versions](docs/credits.md)

## Building the file for authors

This checkout contains original source. Maintainers use Node.js 22.13+ on 22.x or 24+ and npm in a fresh checkout.

```sh
npm ci
npm run setup
node src/local/build.js
```

Open `out/furigana.html` or copy it to a new directory. The file is about 89 MB. Check the embedded notices and applicable redistribution terms before sharing it. Keep generated files and dictionaries out of Git.

## Hosted edition · `legacy`

[Legacy wiki](https://github.com/robmar-net/furigana/wiki/Legacy) · [Hosted Hatena setup](https://github.com/robmar-net/furigana/wiki/Hatena-en)

The following steps and the [illustrated guide](docs/guide-en.md) apply to the hosted reader. Keep existing hosted posts on that path until their index entries are retired safely. [Hosted setup and other portals](docs/runbook-en.md#port)

### Once

Use Node.js 22.13 or later in the 22 series, or 24+, with npm. First launch downloads the dictionary.

```sh
git clone --branch legacy https://github.com/robmar-net/furigana.git
cd furigana
npm ci
npm start
```

Open the local address printed in the terminal. Select **English**. For a blog other than robmar.hatenablog.com, set your own origin in `site.local.json` as shown in the guide. Keep a separate working folder per blog. Back up earlier approvals and prepare those posts again. The earlier editor could preselect changes.

### For each post

1. Run `npm start`. Load a URL or saved HTML. Confirm the article and your permission to share it.
2. Attach one TXT file in your usual AI chat and paste the short prompt. Switching language also changes the prompt, file instructions and final note.
3. Open the reply. Decide every suggestion and warning, even after an empty reply. Put just the approved JSON in `corrections/`, even if nothing changed.
4. In a second terminal run `npm run build -- --base-url https://static.example.org/furigana/` with your own static directory URL. Upload only the contents of `dist/`. Paste the printed tag into the footer once. Replace it when the reader changes. Back up `workspace/` and your approved files privately.

### For readers

Choose **ふりがなを表示** on a prepared full post. Hiding readings preserves the author’s ruby. Automated readings may be wrong. Home and archive pages have no button.

### Check the readings locally

Run `npm run test:corpus` after setup to compare nine short examples with the original output and the expected readings. The report distinguishes matching readings from mismatches sent for review and misses.

### Try the screen preview

Save the [preview folder](preview/) locally and open `index.html` in your browser. Select **English**, then **Review** to choose a reading for 昨日. Open **Reader** and toggle furigana. The author's reading for 澪 stays visible.

The preview uses a short original story, 雨の駅. It simulates the workflow without reading URLs, opening or saving files, changing your clipboard or contacting a chat service.

## Thanks and reuse

We could compare Japanese readings in context thanks to the people who build and maintain [kuromoji.js](https://github.com/takuyaa/kuromoji.js), [@patdx/kuromoji](https://www.npmjs.com/package/@patdx/kuromoji), IPADIC, [Lindera](https://github.com/lindera/lindera) and [UniDic](https://clrd.ninjal.ac.jp/unidic/). We are grateful for the care and years of work behind these tools and dictionaries.

Their work encouraged us to write a small tool of our own. If any part is useful to you, please copy it and adapt it to your site. Keep the copyright and [MIT license](LICENSE) notices with any copies you share.

External software and dictionaries retain their own licenses. This repository excludes third-party source files, dictionary data and real blog articles.

© 2026 robmar / Robert Maron
