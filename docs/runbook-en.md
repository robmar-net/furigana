# Furigana for a blog

[日本語](runbook-ja.md) · [Illustrated guide](guide-en.md) · [Project](../README.en.md) · [Tools and credits](credits.md)

**Once** — Install the editor, choose the blog and add one footer tag after your first build.

**Each article** — Send one attachment in chat, check uncertain readings and keep one approved JSON. Rebuild and upload the public files.

**Readers** — On a prepared post, choose **ふりがなを表示** to show readings and **ふりがなを隠す** to hide them. Existing manual ruby stays in place. Automated readings may be wrong.

## 1. Set up on your computer

Use a terminal, Git, npm and Node.js 22.13+ in the 22 series or 24+. Tested on macOS with Node.js 25.2.1, npm 11.6.2 and Chrome. Use a recent browser with ES modules and Web Crypto. You also need permission to edit the footer and a static HTTPS directory you control. No chat API key is needed.

```sh
git clone https://github.com/robmar-net/furigana.git
cd furigana
npm ci
```

For a new blog, put this JSON in `site.local.json` beside `package.json`. Replace the origin with yours. Use HTTPS with no path, trailing slash or custom port. The default is `https://robmar.hatenablog.com`.

```json
{"site":"hatena","origin":"https://example.org"}
```

Run `npm start`. Leave the terminal open, follow the printed `http://127.0.0.1:…/` address and select **English**. Restart after changing settings. The port can change. Stop with Ctrl+C.

The first run downloads and checks the dictionary. In our installation the dependencies occupied about 110 MB of files plus a 46,359,995-byte dictionary ZIP. The archive expands to about 199 MB in memory. Allow additional memory for analysis. The reader script itself is about 10 KB before compression. If setup fails, retry `npm run setup` with internet access, then reopen the article. The local editor works with saved HTML offline once installed. Chat and publishing need their own connections.

## 2. Prepare one article

The editor excludes hidden attributes, inline hiding such as `display:none` or `visibility:hidden`, and the readings in a title’s ruby. External stylesheets are not evaluated. For sensitive sections, use `data-furi-skip` on your own template and check the preview and TXT before sharing. After upgrading, prepare affected posts again if their selected text changes. A different body revision prevents an old map from being applied.

1. Paste the final address of an individual post and choose **Load article**. Alternatively enter its URL and choose **Open HTML or saved review** to load UTF-8 HTML. An absolute canonical link can supply the URL. Use the page as readers see it. Home, archive, preview and ambiguous pages are unsuitable.
2. Check title, address, text and any analysis warnings. Existing ruby is shown separately. Confirm **I can share this article** only if you have the right to send that text. Confirming a newer version makes previous approvals for this URL inactive.
3. Choose **Download request**, attach the TXT in your usual ChatGPT, Claude or Gemini web chat and choose **Copy prompt**. Paste the prompt in the chat. If copying is blocked, select it manually. Answer only questions about intended readings. Use a chat/account that permits this material. The editor never submits it automatically.
4. Choose **I have the reply**. Drop the returned TXT, choose its file, or paste the JSON under **My chat returned text**. A single fenced JSON block also works. A missing end code or truncated attachment requires a fresh complete exchange.
5. For each flagged occurrence, keep the original, use the suggestion or omit the reading. Changes to any part of a dictionary-supported reading, proposed readings for unknown words and suggested omissions appear first. Expand other suggestions as needed. Dictionaries can also be wrong. For example, 行った can mean “went” or “conducted”. Check names and readings important to the story.
6. Choose **Save corrections** even when there are no edits. Check Downloads. Move **only** the resulting `furigana-…-corrections.json` into `corrections/`. Keep one per post. Move an older version to a private backup. The request TXT and chat reply stay outside this folder.

To revisit a decision, restart the editor and use **Open HTML or saved review** on the approved JSON. Keep the matching `workspace/`. To try an original example locally, use the [sample HTML](../test/fixtures/hatena.html) with the example origin and `https://example.org/entry/story`. Select the file instead of fetching the sample URL. The [screen preview](../preview/) illustrates the three steps without creating files.

## 3. Publish and connect Hatena

In a second terminal in the project directory run `npm run build`. It checks **all** approved entries together. Back up the current hosted files and footer first. Upload **only the contents of `dist/`** to a dedicated HTTPS directory. Upload `maps/` and `LICENSE`, then `reader.js`, then `index.json` last. Keep older referenced maps available while caches refresh. Nothing uploads automatically.

Replace the sample host and path in the [footer tag](../examples/hatena-footer.html). In [Hatena’s design settings](https://help.hatenablog.com/entry/blogparts), choose **デザイン → カスタマイズ → フッタ**. Append this tag once and click **変更を保存する**. Preserve existing footer contents.

```html
<script type="module" crossorigin="anonymous" src="https://static.example.org/furigana/reader.js"></script>
```

For later posts just repeat review, build and upload. [Check the mobile theme](https://help.hatenablog.com/entry/design/smartphone). Responsive mode uses desktop settings. For a separate phone layout check whether its footer accepts HTML on your plan and add the tag there if needed.

**Host settings.** Serve the module as `text/javascript` and JSON as `application/json` at their exact URLs without login or redirects. On a separate origin allow anonymous reads of the module, index and maps with `Access-Control-Allow-Origin: https://example.org` using your actual blog origin. Revalidate the index and script. Cache hash-named maps as immutable. See the [nginx example](../examples/hosting.conf.example). Ensure the page policy allows the static origin for scripts and fetches. Keep the local server private.

**Check on desktop and phone.** Open a prepared post. Toggle twice and confirm that links and manual ruby work. Check one unprepared post, the home page and the archive for the absence of controls. Only prepared articles should request maps, and only on demand. Check the actual theme after any update.

<a id="port"></a>
## 4. Move to another blog or portal

1. Use [the second example](../examples/portal.html) as a template. Set `{"site":"portal","origin":"https://example.org"}` in `site.local.json` using the real origin. Restart. Use one `main[data-story]` with one `.story-body`. Put navigation and comments outside. Mark excluded subtrees with `data-furi-skip`.
2. The portal key includes the query string and ignores the fragment. Use a stable public URL and matching canonical link. Hatena uses the full `/entry/…` path and ignores tracking queries and fragments. Text order, whitespace and markup boundaries matter. If your markup differs, update the shared extraction in `src/reader.js` for both preparation and display, then prepare affected articles again.
3. Insert `<script type="module" src="/furigana/reader.js?site=portal"></script>` once in the template. Same-origin files need no cross-origin header. For another host use an absolute URL and the settings above. The button goes just before the article body. On dynamically assembled pages load the module after the final body exists. Use equivalent saved HTML for preparation. A site without a script insertion point needs help from its maintainer.
4. Test with the example URL `https://example.org/novel?a=2` and a saved local copy of the example. Follow steps 2 and 3. After a text change the old map must be refused. Prepare a fresh approval, build and check again. For a local automated rehearsal use `npm test` and `npm run test:browser` with Chrome or `CHROMIUM_EXECUTABLE`. The chat replies and article hosts in these tests are simulated.

## 5. Backup, recovery and withdrawal

- If a build stops at `build.lock`, check the process ID and start time. Wait for a running build. If the tool reports an interrupted local build, run `npm run build -- --recover` to archive the inactive lock, then `npm run build` again. Recovery refuses a live or unknown owner. For an empty legacy lock, verify no build is active on any computer using this folder. Back up the workspace and rename that lock to a unique backup name only when certain it is idle. If unsure, leave it in place. If `dist/` is absent, check the prior `workspace/dist-…` before uploading anything.
- Back up `workspace/`, `corrections/` and your settings privately. Each approval needs its original job and baseline. The public maps contain positions and readings, which may reveal words. Publish maps only for material intended to be public.
- A failed URL import can be retried with saved HTML. Limits are 4 MB for HTML, 10,000 text segments, 100,000 UTF-16 units, 2 MB for the raw reply before unwrapping, and 12 MB for saved approvals. If an edit is rejected, correct the indicated row and resubmit the whole reply. Old F1 files need a new review.
- Missing job or changed version? Check the private backup and confirmed article. If unavailable, repeat the review. A failed build leaves the previous output intact. Check duplicate files and keep only approved JSON. After a successful replacement the terminal shows the prior output under `workspace/dist-…`.
- No button? Check the URL, page layout, index, script type and cross-origin headers. If readings fail, retry or compare the current article with the saved version. Rebuild after a text change. To withdraw one post, back up its approval elsewhere and rebuild with the remaining posts. Empty builds are blocked.
- To disable all readings, remove the added tag or restore the original footer. To reinstate an earlier release, restore the compatible maps and reader first, then its index. Check the prepared post again. No post edits are needed.

## Thanks and permission to reuse

We deeply appreciate the people who created and maintained Kuromoji, IPADIC, Lindera and UniDic. Their work made this little tool possible. If something here helps, please copy it and adapt it to your own site. Keep [the MIT notice](../LICENSE) for our original work, © 2026 robmar / Robert Maron. [Third-party tools and dictionaries](credits.md) have their own terms.
