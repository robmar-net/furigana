# Furigana

Add furigana to a Japanese blog post, correct individual readings and paste the result back into your editor.

[日本語](README.md) · [MIT license](LICENSE)

**[Open online](https://robmar-net.github.io/furigana/)** · **[Download furigana.html](https://github.com/robmar-net/furigana/releases/latest/download/furigana.html)** (about 89 MB) · [SHA256SUMS](https://github.com/robmar-net/furigana/releases/latest/download/SHA256SUMS)

[Illustrated quick start](https://github.com/robmar-net/furigana/wiki/Quick-Start-en) · [Hatena Blog](https://github.com/robmar-net/furigana/wiki/Hatena-local-en) · [Release notes](https://github.com/robmar-net/furigana/releases/latest)

**For non-public or confidential text, use the downloaded file and verify its SHA-256 before opening it.** For public text or a sample, you can open the online version. Both process the text in your browser. GitHub sees your visit but receives no pasted text. The online version can change between visits without notice. Only the downloaded file can be opened offline.

**Choose English → Try a sample → Add furigana.** Both dictionaries are built in. You can try the editor without an account, API key, terminal or server. [How to check your download](docs/runbook-en.md#check-the-download)

1. Choose **English**. Keep the original article. Paste its source from **HTML編集** in Hatena’s visual mode or **編集** in Markdown or はてな記法 mode. Select the matching format. To explore safely, choose **Try a sample**.
2. Select **Add furigana**. For a word or place with several readings, choose a suggested reading or enter your own for that occurrence. Resolve the review queue. You can optionally ask AI using one TXT file.
3. Choose **View result → Copy HTML**. Paste back into the same editing tab, check the preview and save. Keep the original until you reopen the post and check the markup.

Return later with the current source and choose **Edit existing** or **Remove generated**. Only recognized `furigana-auto` readings belong to the tool. A missing class protects the annotation. A public URL is for selecting a single passage.

**Taking a break?** On the review screen choose **Save review file**. Reopen `furigana-private-review.json` with **Open review file** in the same editor version. It contains the full, unencrypted source. Keep it private. Only the optional request TXT is intended for a chat.

**Before sharing with AI** — An older request TXT may include text between Hatena’s `>|` and `|<` markers. Reopen the original in v0.1.1 or later, select the notation format and create a fresh request. Check it before sharing.

[Author guide and recovery](docs/runbook-en.md) · [Credits and versions](docs/credits.md)

## Building the file for authors

This checkout contains original source. Maintainers use Node.js 22.13+ on 22.x or 24+ and npm in a fresh checkout.

```sh
npm ci
npm run setup
node src/local/build.js
```

Open `out/furigana.html` or copy it to a new directory. The file is about 89 MB. Check the embedded notices and applicable redistribution terms before sharing it. Keep generated files and dictionaries out of Git. The build also writes `out/SHA256SUMS` for verification.

## Hosted edition · `legacy`

[Legacy wiki](https://github.com/robmar-net/furigana/wiki/Legacy) · [Hosted Hatena setup](https://github.com/robmar-net/furigana/wiki/Hatena-en)

## Thanks and reuse

We could compare Japanese readings in context thanks to the people who build and maintain [kuromoji.js](https://github.com/takuyaa/kuromoji.js), [@patdx/kuromoji](https://www.npmjs.com/package/@patdx/kuromoji), IPADIC, [Lindera](https://github.com/lindera/lindera) and [UniDic](https://clrd.ninjal.ac.jp/unidic/). We are grateful for the care and years of work behind these tools and dictionaries.

Their work encouraged us to write a small tool of our own. If any part is useful to you, please copy it and adapt it to your site. Keep the copyright and [MIT license](LICENSE) notices with any copies you share.

External software and dictionaries retain their own licenses. This repository excludes third-party source files, dictionary data and real blog articles.

© 2026 robmar / Robert Maron
