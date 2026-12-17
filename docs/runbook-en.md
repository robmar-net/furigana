# Furigana for a blog

[日本語](runbook-ja.md) · [Project](../README.en.md) · [Tools and credits](credits.md)

## The single file

**[Open online](https://robmar-net.github.io/furigana/)** · **[Download furigana.html](https://github.com/robmar-net/furigana/releases/latest/download/furigana.html)** (about 89 MB) · [SHA256SUMS](https://github.com/robmar-net/furigana/releases/latest/download/SHA256SUMS)

[Illustrated quick start](https://github.com/robmar-net/furigana/wiki/Quick-Start-en) · [Hatena Blog](https://github.com/robmar-net/furigana/wiki/Hatena-local-en)

**For non-public or confidential text, use the downloaded file and verify its SHA-256 before opening it.** For public text or a sample, you can open the online version. Both process the text in your browser. GitHub sees your visit but receives no pasted text. The online version can change between visits without notice. Only the downloaded file can be opened offline.

Choose **English → Try a sample** to explore without a draft. Both dictionaries are included. To continue after closing a tab, save a private review file first.

### Check the download

Save `furigana.html` and `SHA256SUMS` from the same release in one folder. In that folder run `shasum -a 256 -c SHA256SUMS` on macOS or `sha256sum -c SHA256SUMS` on Linux. Look for `furigana.html: OK`. On Windows run `(Get-FileHash .\furigana.html -Algorithm SHA256).Hash` in PowerShell and compare all 64 digits with the first field of `SHA256SUMS`, ignoring case. If the check fails, leave the file closed and download both files from the same release again.

**Before sharing with AI** — An older request TXT may include text between Hatena’s `>|` and `|<` markers. Reopen the original in v0.1.1 or later, select the notation format and create a fresh request. Check it before sharing.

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

In the first Pages test (v0.2.1, 16 December 2026), **Public URL** offered 20 plain paragraphs from [this public Hatena post](https://robmar.hatenablog.com/entry/2026/12/04/124330). The blog allowed the cross-origin request. If another blog blocks it or you need the full post, paste the original editing source.

In **Markdown or Hatena notation**, the editor preserves a recognized Fotolife tag such as `[f:id:sample:20260101000000j:plain]` and checks ordinary text on either side. It leaves unsupported markup alone. Check the original line numbers shown for skipped lines. Some lines have no excerpt to avoid revealing protected text. Compare them with your source before publishing.

### Review with the keyboard

When **Check the readings** opens with pending items, press **Tab**, then **Enter** on **Skip to pending items**. With several items, use the queue to select an occurrence. With one item, the shortcut takes you to its first choice, reading field or acknowledgement. To visit individual words, tab past the shortcut instead.

The preview follows your selection. The controls include a short description for screen readers with the surrounding text, current reading, any proposed change and the reason for checking. After a decision, focus moves to the next reading field or warning. Use **Shift+Tab** from the field to reach its suggested readings. Once the queue is empty, focus moves to **View result**.

### Readings that depend on context

Choose by meaning. In 辛い唐辛子, select からい. In 仕事が辛い, keep つらい. 人気 can mean ひとけ in 人気のない夜道 or にんき in 人気のある歌手. The editor asks about each occurrence when its dictionary lists several readings for a matching common noun or adjective. Check names and unmarked words too.

In those four examples v0.3.0 asked four times, covering both initial errors. In a separate sample of 20 labeled readings, 12 were correct. The new checks flagged six of the eight errors, up from three, while decisions across the full sentences rose from 5 to 13. Three newly flagged targets were already correct. The editor still missed 最中 (もなか for the sweet) and 方 (かた for a person). In the earlier set of 31 targets, 27 were correct and all four errors were flagged, with 13 decisions instead of 12. Skipping AI and importing an empty reply gave identical counts. These small synthetic examples measure review effort and missed errors, without predicting accuracy on your blog.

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

Native ruby works without a footer. To offer readers a switch, expand **Optional reader switch**, copy that code separately and paste it once in the blog’s design footer (フッタ). Test one entry and a list on desktop and phone. Only marked readings should hide. Keep a copy of the preceding footer. Removing the snippet restores ordinary display. A URL still listed by the hosted edition can have a stale control. Rehearse on an unindexed copy first and coordinate any later withdrawal with the publisher. Keep all other hosted posts working.

### Other blogs and portals

Paste a passage into the site’s HTML source editor. Save a draft and verify that the site retains `ruby`, `rt` and `furigana-auto`. If scripts are restricted, use ordinary ruby. The optional switch targets a single Hatena entry. To adapt it, change the page and content selectors for one article on your site and test that links, handwritten ruby and archive pages remain unchanged. You may reuse and adapt the original code under MIT with its notice. We are grateful to the dictionary and software authors. Their terms are listed separately in the [credits](credits.md).

### Maintainer build

In a fresh checkout run `npm ci`, `npm run setup` and `node src/local/build.js`. After verification, the only file needed to run the editor is `out/furigana.html`. Check the notices, digest and actual offline behavior before distribution. The repository excludes the generated bundle. Run `npm test`, `npm run test:corpus`, `npm run test:browser` and `npm run test:clean`. Run `npm run test:local` to rebuild and run all single-file browser suites, including closing and reopening a review. Install Chrome and run `npx playwright install webkit` first. The browser scripts use Chrome and Playwright WebKit. Set `CHROMIUM_EXECUTABLE` or `WEBKIT_EXECUTABLE` for compatible installed executables.

### Required for every release · publish and verify Pages

1. Set the same numeric version in `package.json` and the lockfile. Build from the tested commit. In `out/` run `shasum -a 256 -c SHA256SUMS`. Open the file offline and check the version under **Furigana** against the planned tag (`vX.Y.Z`).
2. In [Releases](https://github.com/robmar-net/furigana/releases), draft the tag at that commit. Attach **both** `out/furigana.html` and `out/SHA256SUMS` before publishing. Do not commit generated files. Publish from GitHub or with your own authenticated GitHub CLI. A tag push alone does not publish the site.
3. Wait for [Publish editor to Pages](https://github.com/robmar-net/furigana/actions/workflows/pages.yml) to finish. Under **Settings → Pages**, keep **GitHub Actions** as the source. The `github-pages` environment allows `main` and release tags (`v*.*.*`). The [workflow](../.github/workflows/pages.yml) checks the tag, HTML version, release asset digest and checksum, then deploys only that file as `index.html`. It checks the public bytes after deployment. A failed post-deployment check requires investigation even if the site is already live.
4. Open [Pages](https://robmar-net.github.io/furigana/) in a fresh tab. Check the version and run the commands below in a new directory, substituting the published tag. Both files must match the release checksum and `cmp` must succeed. Try the sample, paste source, check **Public URL** and copy the result on desktop and phone. Document any browser restrictions. The release check is complete only after verification.

```sh
tag=v0.3.1
gh release download "$tag" -R robmar-net/furigana -p furigana.html -p SHA256SUMS
shasum -a 256 -c SHA256SUMS
curl -fsSL https://robmar-net.github.io/furigana/ -o pages.html
shasum -a 256 pages.html
cmp furigana.html pages.html
```

**Rollback** — In the same workflow choose **Run workflow**, select `main` and enter the previous published tag in `tag`. Repeat step 4 with that tag. This changes Pages only. Download links still follow the latest release. For the first rollback only, `v0.2.0` predates the version label and manifest. Manual deployment checks its pinned SHA-256 against GitHub and the downloaded bytes. Compare the live file with that release and its published digest.

Pages shares an origin with other projects under `robmar-net.github.io`. The editor does not persist drafts. Revisit origin isolation before adding browser storage. Keep the legacy reader off this site.

### Which branch receives a fix?

- Use `main` for the single-file editor, Pages and its release process. Use `legacy` for the hosted server, reader and footer. For shared code or dependencies, check both branches. Apply the smallest relevant fix and regression test separately to each affected branch. Record the corresponding commits or why a backport is unnecessary.
- For a hosted release, test the exact `legacy` commit in a fresh checkout with `npm ci`, `npm run setup`, `npm test`, `npm run test:corpus`, `npm run test:browser` and `npm run test:clean`. Publish an annotated Git tag `legacy-vX.Y.Z` on that commit. Include changes and upgrade instructions in the tag message. Push just that tag and verify its commit on GitHub.
- Distribute the tagged source through GitHub’s **Tags** page. Each operator builds their own `dist/`. Reserve published GitHub Releases and `vX.Y.Z` tags for the single-file editor, since publishing a Release triggers Pages. See the [security policy](../SECURITY.md).

## Hosted edition · legacy

The remaining sections describe the separate hosted edition retained on `legacy`. [Illustrated hosted guide](guide-en.md).

**Once** — Install the editor, choose the blog and add one footer tag after your first build.

**Each article** — Send one attachment in chat, check uncertain readings and keep one approved JSON. Rebuild and upload the public files.

**Readers** — On a prepared post, choose **ふりがなを表示** to show readings and **ふりがなを隠す** to hide them. Existing manual ruby stays in place. Automated readings may be wrong.

### 1. Set up on your computer

Use a terminal, Git, npm and Node.js 22.13+ in the 22 series or 24+. Tested on macOS with Node.js 25.2.1, npm 11.6.2 and Chrome. Use a recent browser with ES modules and Web Crypto. You also need permission to edit the footer and a static HTTPS directory you control. No chat API key is needed.

```sh
git clone --branch legacy https://github.com/robmar-net/furigana.git
cd furigana
npm ci
```

**One working folder per blog.** Use a separate clone, private `workspace/`, `corrections/` and public directory for each blog. Opening a review and building both check the site type and exact HTTPS origin of the linked job. A mismatch stops the build before replacing `dist/`.

**Upgrading from the editor with preselected suggestions.** Back up the entire existing folder, hosting and footer. Use a fresh clone and prepare each post again. Even earlier F2 files cannot establish which changes you reviewed. The new editor rejects these files (`legacy`) and leaves them in place.

For a new blog, put this JSON in `site.local.json` beside `package.json`. Replace the origin with yours. Use HTTPS with no path, trailing slash or custom port. The default is `https://robmar.hatenablog.com`.

```json
{"site":"hatena","origin":"https://example.org"}
```

Run `npm start`. Leave the terminal open, follow the printed `http://127.0.0.1:…/` address and select **English**. Restart after changing settings. The port can change. Stop with Ctrl+C.

The first run downloads and checks the dictionary. In our installation the dependencies occupied about 110 MB of files plus a 46,359,995-byte dictionary ZIP. The archive expands to about 199 MB in memory. Allow additional memory for analysis. The reader script itself is about 10 KB before compression. If setup fails, retry `npm run setup` with internet access, then reopen the article. The local editor works with saved HTML offline once installed. Chat and publishing need their own connections.

### 2. Prepare one article

The editor excludes hidden attributes, inline hiding such as `display:none` or `visibility:hidden`, and manual ruby readings. The visible base text in titles and articles goes into the request as read-only context. The same text in the article also affects the revision. External stylesheets are not evaluated. For sensitive sections, use `data-furi-skip` on your own template and check the preview and TXT before sharing. After upgrading, prepare affected posts again if their selected text changes. A different body revision prevents an old map from being applied.

1. Paste the final address of an individual post and choose **Load article**. Alternatively enter its URL and choose **Open HTML or saved review** to load UTF-8 HTML. An absolute canonical link can supply the URL. Use the page as readers see it. Home, archive, preview and ambiguous pages are unsuitable.
2. Check title, address, text and any analysis warnings. Manual readings are listed locally. Confirm **I can share this article** only if you have the right to send that text. Confirming a newer version makes previous approvals for this URL inactive.
3. Choose **Download request**, attach the TXT in your usual ChatGPT, Claude or Gemini web chat and choose **Copy prompt**. Paste the prompt in the chat. If copying is blocked, select it manually. Answer only questions about intended readings. Use a chat/account that permits this material. The editor never submits it automatically.
4. Choose **I have the reply**. Drop the returned TXT, choose its file, or paste the JSON under **My chat returned text**. A single fenced JSON block also works. A missing end code or truncated attachment requires a fresh complete exchange.
5. Check every item. All suggestions start pending. Use the suggestion, keep the original, omit it or enter hiragana for that occurrence. Keep any indicated ending. **Accept all remaining AI readings** applies the displayed number of undecided reading suggestions only. It leaves earlier choices, omissions and separate warnings alone. Even an empty reply can leave unknown readings, conflicting or missing evidence, numbers and context after manual ruby. Acknowledge failed lines separately. A failed baseline leaves that line without automatic readings. Agreement on pronunciation does not guarantee the right reading. Check names and the two senses of 行った.
6. Choose **Save corrections** even when there are no edits. Check Downloads. Move **only** the resulting `furigana-…-corrections.json` into `corrections/`. Keep one per post. Move an older version to a private backup. The request TXT and chat reply stay outside this folder.

To revisit a decision, restart the editor and use **Open HTML or saved review** on the approved JSON. Keep the matching `workspace/`. To try an original example locally, use the [sample HTML](../test/fixtures/hatena.html) with the example origin and `https://example.org/entry/story`. Select the file instead of fetching the sample URL. The [screen preview](../preview/) illustrates the three steps without creating files.

### 3. Publish and connect Hatena

In a second terminal run `npm run build -- --base-url https://static.example.org/furigana/` with your own **public directory URL**, including the final slash. Plain `npm run build` also builds the files, but needs the URL to print a usable tag. Back up the current hosting and footer. Upload **only the contents of `dist/`**. Upload `maps/` and `LICENSE`, then `reader.<hash>.js`, then `index.json` last. Keep older scripts and maps available during the transition. Nothing uploads automatically.

Copy the entire printed [module tag](../examples/hatena-footer.html) into [Hatena’s design settings](https://help.hatenablog.com/entry/blogparts) under **デザイン → カスタマイズ → フッタ**. Replace any previous Furigana tag. Keep the rest of the footer. In the standard editor, choose **変更を保存する**. If your plan offers [design drafts](https://help.hatenablog.com/entry/design-staging), save and preview all pending changes before choosing **変更を公開する**.

A change to the reader requires a fresh tag with its matching `integrity` value. Map-only changes leave the tag intact. Keep the script bytes unchanged, including line endings. Browsers check the [SHA-384 integrity](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Subresource_Integrity) of the module. Map hashes are checked against the unsigned index. Keep the static host trustworthy because replacing both the index and maps can change readings.

For later posts just repeat review, build and upload. [Check the mobile theme](https://help.hatenablog.com/entry/design/smartphone). Responsive mode uses desktop settings. For a separate phone layout check whether its footer accepts HTML on your plan and add the tag there if needed.

**Host settings.** Serve the module as `text/javascript` and JSON as `application/json` at their exact URLs without login or redirects. On a separate origin allow anonymous reads of the module, index and maps with `Access-Control-Allow-Origin: https://example.org` using your actual blog origin. Revalidate the index. Cache hash-named scripts and maps as immutable. See the [nginx example](../examples/hosting.conf.example). Ensure the page policy allows the static origin for scripts and fetches. Keep the local server private.

**Check on desktop and phone.** Open a prepared post. Toggle twice and confirm that links and manual ruby work. Check one unprepared post, the home page and the archive for the absence of controls. Only prepared articles should request maps, and only on demand. Check the actual theme after any update.

<a id="port"></a>
### 4. Move to another blog or portal

1. Use [the second example](../examples/portal.html) as a template. Set `{"site":"portal","origin":"https://example.org"}` in `site.local.json` using the real origin. Restart. Use one `main[data-story]` with one `.story-body`. Put navigation and comments outside. Mark excluded subtrees with `data-furi-skip`.
2. The portal key includes the query string and ignores the fragment. Use a stable public URL and matching canonical link. Hatena uses the full `/entry/…` path and ignores tracking queries and fragments. Text order, whitespace and markup boundaries matter. If your markup differs, update the shared extraction in `src/reader.js` for both preparation and display, then prepare affected articles again.
3. Insert the generated tag with `?site=portal` once in the template. Same-origin files need no cross-origin header. For another host use an absolute URL and the settings above. The button goes just before the article body. On dynamically assembled pages load the module after the final body exists. Use equivalent saved HTML for preparation. A site without a script insertion point needs help from its maintainer.
4. Test with the example URL `https://example.org/novel?a=2` and a saved local copy of the example. Follow steps 2 and 3. After a text change the old map must be refused. Prepare a fresh approval, build and check again. For a local automated rehearsal use `npm test` and `npm run test:browser` with Chrome or `CHROMIUM_EXECUTABLE`. The chat replies and article hosts in these tests are simulated.

### 5. Backup, recovery and withdrawal

- If a build stops at `build.lock`, check the process ID and start time. Wait for a running build. If the tool reports an interrupted local build, run `npm run build -- --recover` to archive the inactive lock, then `npm run build` again. Recovery refuses a live or unknown owner. For an empty legacy lock, verify no build is active on any computer using this folder. Back up the workspace and rename that lock to a unique backup name only when certain it is idle. If unsure, leave it in place. If `dist/` is absent, check the prior `workspace/dist-…` before uploading anything.
- Back up `workspace/`, `corrections/` and your settings privately. Each approval needs its original job and baseline. The public maps contain positions and readings, which may reveal words. Publish maps only for material intended to be public.
- A failed URL import can be retried with saved HTML. Limits are 4 MB for HTML, 10,000 text segments, 100,000 UTF-16 units, 2 MB for the raw reply before unwrapping, and 12 MB for saved approvals. If an edit is rejected, correct the indicated row and resubmit the whole reply. Old F1 files need a new review.
- Missing job or changed version? Check the private backup and confirmed article. If unavailable, repeat the review. A failed build leaves the previous output intact. Check duplicate files and keep only approved JSON. After a successful replacement the terminal shows the prior output under `workspace/dist-…`.
- No button? Check the URL, page layout, index, script type and cross-origin headers. If readings fail, retry or compare the current article with the saved version. Rebuild after a text change. To withdraw one post, back up its approval elsewhere and rebuild with the remaining posts. Empty builds are blocked.
- To disable all readings, remove the added tag or restore the original footer. To reinstate an earlier release, restore the compatible maps and reader first, then its index and matching footer tag. Check the prepared post again. No post edits are needed.

## Thanks and permission to reuse

We deeply appreciate the people who created and maintained Kuromoji, IPADIC, Lindera and UniDic. Their work made this little tool possible. If something here helps, please copy it and adapt it to your own site. Keep [the MIT notice](../LICENSE) for our original work, © 2026 robmar / Robert Maron. [Third-party tools and dictionaries](credits.md) have their own terms.
