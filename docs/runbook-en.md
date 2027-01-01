# Furigana for a blog

[日本語](runbook-ja.md) · [Project](../README.en.md) · [Tools and credits](credits.md) · [Maintainer guide](maintainer-en.md)

## The single file

**[Open online](https://robmar-net.github.io/furigana/)** · **[Download furigana.html](https://github.com/robmar-net/furigana/releases/latest/download/furigana.html)** (about 24 MB) · [SHA256SUMS](https://github.com/robmar-net/furigana/releases/latest/download/SHA256SUMS)

[Illustrated quick start](https://github.com/robmar-net/furigana/wiki/Quick-Start-en) · [Hatena Blog](https://github.com/robmar-net/furigana/wiki/Hatena-local-en)

**For non-public or confidential text, use the downloaded file and verify its SHA-256 before opening it.** For public text or a sample, you can open the online version. Both process the text in your browser. GitHub sees your visit but receives no pasted text. Once downloaded, `furigana.html` makes zero network requests and runs completely offline. The online version can change between visits without notice.

Choose **Try a sample** to explore without a draft (the editor opens in English unless your browser’s first language is Japanese; switch with **English** / **日本語**). The MeCab-IPADIC dictionary is built in, and source, review and editable output all live on one modal-free screen. Because the editor uses no browser storage or local session files, save your current output as a Hatena Blog draft if you need to pause.

### Check the download

Save `furigana.html` and `SHA256SUMS` from the same release in one folder. In that folder run `shasum -a 256 -c SHA256SUMS` on macOS or `sha256sum -c SHA256SUMS` on Linux. Look for `furigana.html: OK`. On Windows run `(Get-FileHash .\furigana.html -Algorithm SHA256).Hash` in PowerShell and compare all 64 digits with the first field of `SHA256SUMS`, ignoring case. If the check fails, leave the file closed and download both files from the same release again.

### Prepare a post

1. Keep a clean copy. Paste the original editing source or choose **Open file** for a UTF-8 copy (4 MB limit). Choose the matching format. Replacing existing text or an active review with a sample, a file or a fresh run shows an inline confirmation bar rather than a pop-up dialog; cancel it to keep your current text and format untouched.
2. The source section has two actions: **Add furigana** and **Remove generated**. Selecting **Add furigana** reveals the preview, review panel and editable result on the same screen. Only unknown readings, numbers or counters, and words immediately following manual ruby are flagged automatically (ordinary words with multiple readings and proper nouns are not flagged offline). Click any word in the preview, type hiragana including any kana ending and select **Confirm reading**, or select **Omit here**. Selecting **Confirm reading** without changing the field keeps the current reading; **Keep current** appears only for AI proposals (pressing **Enter** while a Japanese IME composition is active does not submit prematurely).
3. Unresolved items stay visible with an explicit count and warning, but you can still export the result at any time. Choose **Accept remaining** to mark remaining items resolved while keeping their current readings (unreviewed AI suggestions are never silently applied). Optional AI review can be skipped.
4. The result box below is directly editable for final tweaks. Once you edit the result directly, a banner notes your manual edits and any review action that would regenerate the result shows an inline confirmation bar before overwriting them. If you have not edited the result box manually, **Copy result** and **Download result as TXT** preserve the original file's CRLF or CR line endings; **Download original** always saves the untouched original bytes. The browser prompts before closing a tab that has unexported changes.
5. Choose **Copy result**. If clipboard access is blocked, copy the selected output manually. Paste back into the original tab, preview before saving, then reopen to check links, images, embeds, manual ruby, the class and formatting. Test first on a disposable draft.

| Hatena editing mode | Source and return tab |
| --- | --- |
| 見たまま | Use **HTML編集** for both directions. The visual tab can rewrite tags. |
| Markdown or はてな記法 | Use **編集** and select **Markdown or Hatena notation**. Keep special syntax and check skipped lines. |
| Dedicated HTML | Use the original HTML source and **HTML or plain text**. |

See [Hatena’s editor tabs](https://help.hatenablog.com/entry/editor/textarea) and [editing modes](https://help.hatenablog.com/entry/editing-mode). The preview focuses on readings and omits protected material from editing. The output preserves existing code, including scripts, so publish only source you trust. Source and AI reply limits are 4 MB and 2 MB.

Pasting text or opening a `.md`/`.txt` file with Markdown or Hatena markers automatically selects **Markdown or Hatena notation** unless you manually chose **HTML or plain text** first (in which case an inline banner offers to switch formats). In **Markdown or Hatena notation**, the editor protects fenced and Hatena super-pre code blocks (```` ``` ````, `~~~`, `>|...|`), 4-space or tab-indented code lines, inline code, backslash-escaped tag markers (`\<tag>`), HTML tags and comments, Hatena heading anchors and category prefixes (`*`, `**`, `***`, `*name*`, `*[category]`), image syntax, link URLs, link reference definitions, table dividers, bare URLs and recognized macros such as `[f:id:sample:20260101000000j:plain]` and `[tex:...]`, while adding furigana to ordinary prose, headings, lists, blockquotes, emphasis and link text. Because masking is lightweight and line-oriented rather than a full CommonMark parser, prose indented with 4 or more spaces or tabs, unclosed code fences and uncommon inline syntax may be skipped or left unchanged conservatively, so check the skipped-lines list and preview before saving.

### Review with the keyboard

After **Add furigana** completes, focus moves to the **Check the readings** heading on the same screen. When pending items exist, press **Tab** and **Enter** on **Skip to pending items**. With several items, pick from the review queue; with one item, focus goes straight to the reading field or **Acknowledge**. To visit words one by one in the preview, tab past the shortcut instead.

The preview follows your selection. Screen-reader descriptions include surrounding context, the current reading, any AI suggestion and the reason for checking. After each decision, focus advances to the next reading field or warning, and once the queue is empty, focus moves to **Copy result**.

### Readings that depend on context and proper nouns

A single MeCab-IPADIC dictionary cannot distinguish words whose reading depends on context or place, and **the offline editor does not flag them in the review queue**. Without the AI review step (or reading through the preview yourself), everyday words with multiple readings — such as 市場 (いちば vs しじょう), 上手 (かみて vs じょうず), 大家 (おおや vs たいか), 角 (つの or かど vs かく), 空 (から vs そら), 最中 (もなか vs さいちゅう), 方 (かた vs ほう), 行った (いった vs おこなった), 辛い (からい vs つらい) and 人気 (ひとけ vs にんき) — as well as place and personal names such as 日本橋 (にほんばし vs にっぽんばし), 三田 (みた vs さんだ) and 八幡 (やわた vs はちまん) pass through unnoticed with IPADIC’s default reading. Check them directly in the preview or run the optional AI review below.

### Reuse names with My dictionary

**Available from v0.5.0.** Use a verified local HTML file for private names as well as private drafts.

The same spelling, 日本橋, is read にっぽんばし in Osaka and にほんばし in Tokyo. If you write about Osaka often, you can type the reading once and reuse it.

1. Add furigana to 大阪の日本橋。日本橋でお茶を飲む。 Select the first 日本橋 in the preview, enter にっぽんばし, check **Also add to my dictionary** and choose **Confirm reading**.
2. Under **Readings from my dictionary**, check the other occurrence and choose **Apply to 1 occurrence**. Copy your article before starting the next one.
3. In the same tab, add furigana to また日本橋へ。大阪の日本橋と東京の日本橋。 Uncheck the Tokyo occurrence and choose **Apply to 2 occurrences**. Tokyo keeps にほんばし.

**Before or after writing.** Open **My dictionary (optional)** under Format to enter a word and reading with **Add to dictionary**. If the editor splits 小鳥遊 into 小鳥 and 遊, select 小鳥 in the preview, choose **Extend right** to cover the full name and enter たかなし. If you forgot to register a correction, use **Readings edited in this post** by the result to choose your own changes from the review panel. Directly accepted AI suggestions and edits typed into the final HTML are excluded.

**Check the count.** You see up to 12 occurrences per page. Applying a reading includes selections on every page for that word. Select uncertain matches individually, including numbers, unknown readings and names next to other kanji. Choose at most one overlapping match. You can **Skip this word** and **Review skipped occurrences** later. The review queue and AI batch actions leave dictionary proposals alone. Existing ruby and code are protected. If you need to change only part of a word, you can edit the final result directly.

**Save the dictionary separately.** Choose **Download a copy of the dictionary** and check your downloads for the TXT file. If you choose **Copy dictionary**, paste it into a note before copying anything else. Closing or refreshing the tab clears the list. Next time, use **Open dictionary** to select your TXT file, or choose **Paste list**, paste the lines and select **Load this list**.

```text
日本橋 にっぽんばし
小鳥遊 たかなし
```

Use UTF-8 text up to 1 MB and 5,000 distinct entries. Each spelling must include kanji and fit within 32 Unicode code points. Put one spelling and reading per line, separated by spaces, Japanese spaces or a tab. Include the kana ending in the reading. The editor converts katakana readings to hiragana. Each spelling has one preferred reading. If an import fails, fix the indicated lines and try again. Your active list stays intact.

For another blog, check the list name and count before replacing it or choosing **Detach dictionary**. Readings already applied and the original file stay intact. An optional AI prompt includes readings applied to the article. The rest of the dictionary stays private.

### Pause and resume work

The editor writes nothing to `localStorage`, `sessionStorage` or cookies and does not use separate session files. To take a break, use **Copy result** or **Download result as TXT** and save your work in a Hatena Blog draft or local text file. When you return, paste that draft back into the source field to continue, keeping a clean copy of the original article until you finish.

### Optional chat review (clipboard-first)

1. Expand **Ask AI for a second opinion (optional)** below the review area. In Markdown or Hatena notation, text inside skipped code blocks is excluded. Expand the preview disclosure to inspect what will be shared, then choose **Copy prompt** to copy the complete instructions and marked text to your clipboard and paste directly into your preferred chat (or choose **Download TXT** for very long posts). The prompt specifically instructs the chat to check context-dependent homographs and proper nouns.
2. Selecting **Keep current**, **Acknowledge** or **Confirm reading** with an unchanged field while waiting for a reply does not invalidate the request codes (only editing or omitting readings invalidates them). Paste the chat response directly into the reply box (2 MB limit; **Open reply** also loads a file) — surrounding prose or Markdown code fences are handled automatically — and select **Review proposals**.
3. Truncated replies or responses whose request/end codes do not match are rejected as a whole without changing your current decisions. For complete matching replies, minor formatting differences (extra whitespace, katakana readings, row order or no-op rows) are normalized automatically, valid rows are applied and any skipped rows are reported explicitly with row numbers and reasons. Changes proposed for guarded ordinary readings stay excluded from batch acceptance and require individual review. The tool never sends your article automatically; remember that chat providers may retain whatever you paste.

### Removing generated ruby and optional reader switch

Paste the **current** article source and select **Remove generated**, then confirm in the inline bar. The result box shows the source with recognized `furigana-auto` wrappers stripped. A manual annotation such as `<ruby>澪<rt>みお</rt></ruby>` stays intact, while `<ruby class="furigana-auto">駅<rt>えき</rt></ruby>` returns to 駅. If Hatena changes the class or structure, that annotation is preserved so you can compare it with your backup. To recover subsequent edits, merge the relevant passage rather than replacing the entire post.

Native ruby works without a footer. To offer readers a switch, expand **Optional reader switch** at the bottom of the page, copy that code separately and paste it once in the blog’s design footer (フッタ). Test one entry and a list on desktop and phone. Only marked readings should hide. Keep a copy of the preceding footer; removing the snippet restores ordinary display.

### Other blogs and portals

Paste a passage into the site’s HTML source editor. Save a draft and verify that the site retains `ruby`, `rt` and `furigana-auto`. If scripts are restricted, use ordinary ruby. The optional switch targets a single Hatena entry. To adapt it, change the page and content selectors for one article on your site and test that links, handwritten ruby and archive pages remain unchanged. You may reuse and adapt the original code under MIT with its notice. We are grateful to the dictionary and software authors; their terms are listed separately in the [credits](credits.md).

### Maintainers and legacy edition

For local builds, tests, automated releases and GitHub Pages rollbacks, see the [Maintainer guide](maintainer-en.md). For the separate hosted edition, see the [legacy wiki](https://github.com/robmar-net/furigana/wiki/Legacy).

## Thanks and permission to reuse

We deeply appreciate the people who created and maintained kuromoji.js, @patdx/kuromoji and MeCab-IPADIC. Their work made this little tool possible. If something here helps, please copy it and adapt it to your own site. Keep [the MIT notice](../LICENSE) for our original work, © 2026 robmar / Robert Maron. [Third-party tools and dictionaries](credits.md) have their own terms.
