# Furigana for a blog

[日本語](runbook-ja.md) · [Project](../README.en.md) · [Tools and credits](credits.md) · [Maintainer guide](maintainer-en.md)

## The single file

**[Open online](https://robmar-net.github.io/furigana/)** · **[Download furigana.html](https://github.com/robmar-net/furigana/releases/latest/download/furigana.html)** (about 89 MB) · [SHA256SUMS](https://github.com/robmar-net/furigana/releases/latest/download/SHA256SUMS)

[Illustrated quick start](https://github.com/robmar-net/furigana/wiki/Quick-Start-en) · [Hatena Blog](https://github.com/robmar-net/furigana/wiki/Hatena-local-en)

**For non-public or confidential text, use the downloaded file and verify its SHA-256 before opening it.** For public text or a sample, you can open the online version. Both process the text in your browser. GitHub sees your visit but receives no pasted text. The online version can change between visits without notice. Only the downloaded file can be opened offline.

Choose **English → Try a sample** to explore without a draft. Both dictionaries are included. To continue after closing a tab, save a private review file first.

### Check the download

Save `furigana.html` and `SHA256SUMS` from the same release in one folder. In that folder run `shasum -a 256 -c SHA256SUMS` on macOS or `sha256sum -c SHA256SUMS` on Linux. Look for `furigana.html: OK`. On Windows run `(Get-FileHash .\furigana.html -Algorithm SHA256).Hash` in PowerShell and compare all 64 digits with the first field of `SHA256SUMS`, ignoring case. If the check fails, leave the file closed and download both files from the same release again.

### Prepare a post

1. Keep a clean copy. Paste the original editing source or choose **Open file** for a UTF-8 copy. Choose the correct format. The editor asks before replacing your text with a sample, a file or a public passage. Close the dialog to keep your text and format.
2. Select **Add furigana**. Both dictionaries run on your device. Check the pending items first. For 日本橋, confirm the reading at each occurrence even when the dictionaries agree. Choose the にほんばし button in Tokyo and にっぽんばし in Osaka. For 三田 station choose みた in Tokyo or さんだ in Hyogo. The editor cannot determine the location. If lookup fails, check the reading manually. You can also click any marked word, enter hiragana including the ending, then **Save reading** or **Omit here**. To add a missed word choose **Add by selection**, select the complete word in its segment and enter the reading. Omissions can reappear as candidates on a later import.
3. You can skip AI. Once every required decision is resolved, choose **View result**. Use **View original** to download an untouched copy. To preserve the line endings of an imported file, leave the source field untouched, correct readings in the review screen and choose **Download result as TXT**. Copying or pasting can change line endings.
4. Choose **Copy HTML**. If blocked, copy the selected output manually. Paste only the intended scope into the original tab. Preview before saving. Reopen to check links, images, embeds, manual ruby, the class and formatting. Test first on a disposable draft.

| Hatena editing mode | Source and return tab |
| --- | --- |
| 見たまま | Use **HTML編集** for both directions. The visual tab can rewrite tags. |
| Markdown or はてな記法 | Use **編集** and select **Markdown or Hatena notation**. Keep special syntax and check skipped lines. |
| Dedicated HTML | Use the original HTML source and **HTML or plain text**. |

See [Hatena’s editor tabs](https://help.hatenablog.com/entry/editor/textarea) and [editing modes](https://help.hatenablog.com/entry/editing-mode). The preview focuses on readings. It omits protected material from editing. The output preserves existing code, including scripts, so publish only source you trust.

**Public URL** makes one deliberate public request with no login. Select a simple paragraph and replace only that passage. A saved public page works similarly. When blocked or ambiguous, paste editor source. For long articles use shorter passages if the input exceeds 4 MB or 100,000 characters of selected text.

In **Markdown or Hatena notation**, the editor preserves code blocks, inline code and recognized tags such as `[f:id:sample:20260101000000j:plain]` and `[tex:...]`, while adding readings to ordinary text including headings, emphasis and links. If you paste Markdown or Hatena syntax while **HTML or plain text** is selected, the editor prompts you to switch formats. It leaves unsupported markup alone. Check the original line numbers shown for skipped lines. Some lines have no excerpt to avoid revealing protected text. Compare them with your source before publishing.

### Review with the keyboard

When **Check the readings** opens with pending items, press **Tab**, then **Enter** on **Skip to pending items**. With several items, use the queue to select an occurrence. With one item, the shortcut takes you to its first choice, reading field or acknowledgement. To visit individual words, tab past the shortcut instead.

The preview follows your selection. The controls include a short description for screen readers with the surrounding text, current reading, any proposed change and the reason for checking. After a decision, focus moves to the next reading field or warning. Use **Shift+Tab** from the field to reach its suggested readings. Once the queue is empty, focus moves to **View result**.

### Readings that depend on context

Choose by meaning. In 辛い唐辛子, select からい. In 仕事が辛い, keep つらい. 人気 can mean ひとけ in 人気のない夜道 or にんき in 人気のある歌手. The editor asks about each occurrence when its dictionary lists several readings for a matching common noun or adjective. Check context-dependent words such as 最中 (もなか for the sweet) and 方 (かた for a person), as well as names and unmarked words.

### Pause and reopen a review

1. Keep the matching `furigana.html` and your original source. Pages can change between visits. Save any reading you are typing and apply any reply you want included. Choose **Save review file** on the review screen. There is no autosave.
2. Keep `furigana-private-review.json` private. It contains the full, unencrypted reviewed source, including hidden material, accepted reply rows and your decisions. It excludes unsaved fields and any separate draft you typed after going back. Only the optional `furigana-L1-…-en.txt` or `-ja.txt` request is intended for chat. Paste only the finished article back into your blog.
3. In the same version choose **Open review file** on the source screen. Confirm replacement only if you can discard the current draft and review. The editor checks the file locally and returns to the first pending item. In the same tab, **Resume previous review** still works without a file.
4. An incompatible or damaged file leaves the current work in place. Try a previous copy with the matching editor. Use only your own files. The checksum detects accidental changes and cannot establish authorship.

The review limit is 32 MB and 10,000 actions. A separate limit of 25 million work units accounts for repeated edits, proposal rows and text size. Long or complex reviews can reach it earlier. If saving fails, keep the tab open, preserve the original and finish the current review before closing. Use smaller sections next time. Source and AI reply limits remain 4 MB and 2 MB.

### Optional chat review

1. Choose **Prepare request**. In Markdown or Hatena notation, the request excludes ruby inside skipped code blocks. Review the exact shared text and confirm you may send it. Select **Download TXT** and **Copy prompt**. Attach that one file and paste the short prompt in your preferred web chat. The file asks for questions only about uncertain meanings.
2. Use **Open reply** or paste the returned JSON, then **Review proposals**. Read the changes in context. The counted group action applies only eligible pending AI readings. Omissions, previous decisions and warnings require separate attention. A reply with no edits can still leave decisions. Ambiguous words and place names are excluded from batch acceptance. A merged suggestion such as 日本橋駅 applies to the whole phrase. Choose **Decline and review separately** to restore the pending words.
3. If the file is stale or rejected, keep your current choices and prepare a fresh request. The tool never sends your article automatically. The provider may retain what you send.

### Later changes and readers

Open the **current** article source. **Edit existing** lets you change one marked reading without generating new ones. **Remove generated** previews a version with recognized wrappers removed. A manual annotation such as `<ruby>澪<rt>みお</rt></ruby>` stays intact. The generated `<ruby class="furigana-auto">駅<rt>えき</rt></ruby>` returns to 駅. If Hatena changes the class or structure, keep that annotation and compare it with your backup. To recover subsequent edits, merge the relevant passage rather than replacing the entire post.

Native ruby works without a footer. To offer readers a switch, expand **Optional reader switch**, copy that code separately and paste it once in the blog’s design footer (フッタ). Test one entry and a list on desktop and phone. Only marked readings should hide. Keep a copy of the preceding footer. Removing the snippet restores ordinary display.

### Other blogs and portals

Paste a passage into the site’s HTML source editor. Save a draft and verify that the site retains `ruby`, `rt` and `furigana-auto`. If scripts are restricted, use ordinary ruby. The optional switch targets a single Hatena entry. To adapt it, change the page and content selectors for one article on your site and test that links, handwritten ruby and archive pages remain unchanged. You may reuse and adapt the original code under MIT with its notice. We are grateful to the dictionary and software authors. Their terms are listed separately in the [credits](credits.md).

### Maintainers and legacy edition

For local builds, tests, automated releases and GitHub Pages rollbacks, see the [Maintainer guide](maintainer-en.md). For the separate hosted edition, see the [legacy wiki](https://github.com/robmar-net/furigana/wiki/Legacy).

## Thanks and permission to reuse

We deeply appreciate the people who created and maintained kuromoji.js, @patdx/kuromoji, MeCab-IPADIC, Lindera and UniDic. Their work made this little tool possible. If something here helps, please copy it and adapt it to your own site. Keep [the MIT notice](../LICENSE) for our original work, © 2026 robmar / Robert Maron. [Third-party tools and dictionaries](credits.md) have their own terms.
