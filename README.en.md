# Furigana

**Add furigana to a whole post at once. As the writer, you choose how each word is read.**

[日本語](README.md) · [MIT license](LICENSE)

**[Open online](https://robmar-net.github.io/furigana/)** · **[Download furigana.html](https://github.com/robmar-net/furigana/releases/latest/download/furigana.html)** (about 24 MB) · [SHA256SUMS](https://github.com/robmar-net/furigana/releases/latest/download/SHA256SUMS)

[Illustrated quick start](https://github.com/robmar-net/furigana/wiki/Quick-Start-en) · [Hatena Blog](https://github.com/robmar-net/furigana/wiki/Hatena-local-en) · [Release notes](https://github.com/robmar-net/furigana/releases/latest)

In 「会議の最中に、最中を食べた」, the first 最中 means “in the middle of” (*saichū*). The second is a sweet (*monaka*). You can correct just the second reading.

Paste the reviewed text back into your blog editor. If you later remove the generated readings, the ones you originally added by hand stay in place.

[Try the two readings of 最中](https://robmar-net.github.io/furigana/how-furigana-reads/#compare) · [Read the illustrated essay in Japanese](https://robmar-net.github.io/furigana/how-furigana-reads/)

**For non-public or confidential text, use the downloaded file and verify its SHA-256 before opening it.** For public text or a sample, you can open the online version. Both process the text in your browser. GitHub sees your visit but receives no pasted text. Once downloaded, `furigana.html` makes zero network requests and runs completely offline. The online version can change between visits without notice.

**Try a sample → Add furigana.** The editor opens in English unless your browser’s first language is Japanese (switch with **English** / **日本語** at the top). The MeCab-IPADIC dictionary is built in (0 MB WebAssembly, 4 production npm packages) in a single-screen, modal-free editor. You can try it without an account, API key, terminal or server. [How to check your download](docs/runbook-en.md#check-the-download)

1. Keep the original article. Paste its source from **HTML編集** in Hatena’s visual mode or **編集** in Markdown or はてな記法 mode (the format switches automatically when Markdown or Hatena markers are detected, or you can pick it manually). To explore safely, choose **Try a sample**.
2. Select **Add furigana**. Only unknown readings, numbers or counters, and words after manual ruby are flagged automatically — everyday words with multiple readings (such as 市場, 上手, 角, 空 or 方) and proper nouns receive the dictionary’s default reading without a warning. Read through the preview (click any word to change or omit its reading in hiragana) or copy the optional AI prompt from the clipboard to check context-dependent readings (a TXT download is also available for long posts).
3. The result area below is directly editable and can be exported at any time with **Copy result**. Paste back into the same editing tab, check the preview and save. Keep the original until you reopen the post and check the markup.

To strip generated annotations later, paste the current source and choose **Remove generated**. Only recognized `furigana-auto` readings belong to the tool; manual ruby and annotations without that class stay intact.

**Taking a break?** Copy your current result and save it as a draft in Hatena Blog. The editor keeps no browser storage or local session files; when you return, paste that draft back into the editor to continue.

**My dictionary** is available from v0.5.0. Register `日本橋 にっぽんばし` once and select just the Osaka occurrences in your next post. Save a separate TXT copy before closing the tab. [Try the two-post example](docs/runbook-en.md#reuse-names-with-my-dictionary).

[Author guide and recovery](docs/runbook-en.md) · [Credits and versions](docs/credits.md)

## Building the file for authors

This checkout contains original source. Maintainers use Node.js 22.13+ on 22.x or 24+ and npm in a fresh checkout.

```sh
npm ci
npm run build
```

Open `out/furigana.html` or copy it to a new directory. The file is about 24 MB (embedded MeCab-IPADIC, 0 MB WebAssembly, 4 production npm packages). Check the embedded notices and applicable redistribution terms before sharing it. Keep generated files and dictionaries out of Git. The build also writes `out/SHA256SUMS` for verification. See the [maintainer guide](docs/maintainer-en.md) for tests, automated releases and GitHub Pages rollbacks.

## Hosted edition · `legacy`

[Legacy wiki](https://github.com/robmar-net/furigana/wiki/Legacy) · [Hosted Hatena setup](https://github.com/robmar-net/furigana/wiki/Hatena-en)

## Thanks and reuse

We could annotate Japanese text in the browser thanks to the people who created [kuromoji.js](https://github.com/takuyaa/kuromoji.js) and maintain [@patdx/kuromoji](https://www.npmjs.com/package/@patdx/kuromoji) and MeCab-IPADIC. We are grateful for the care and years of work behind these tools and dictionary.

Their work encouraged us to write a small tool of our own. If any part is useful to you, please copy it and adapt it to your site. Keep the copyright and [MIT license](LICENSE) notices with any copies you share.

External software and dictionaries retain their own licenses. This repository excludes third-party source files, dictionary data and real blog articles.

© 2026 robmar / Robert Maron
