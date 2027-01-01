# Maintainer guide

[日本語](maintainer-ja.md) · [Project](../README.en.md) · [Author guide](runbook-en.md) · [Credits and versions](credits.md) · [Security policy](../SECURITY.md)

This guide covers building, testing, releasing, rolling back GitHub Pages and maintaining branches for the single-file `furigana.html` editor. Authors using the editor do not need Node.js (see the [Author guide](runbook-en.md)).

## Local build

Use Node.js (`22.13+` in the 22 series or `24+`) and npm in a fresh checkout. Node.js is used for building and testing only.

```sh
npm ci
npm run build
```

- `npm run build` verifies the 12 embedded MeCab-IPADIC files from `@patdx/kuromoji` by SHA-256 in [src/local/assets.js](../src/local/assets.js) and bundles the single-file editor `out/furigana.html` (about 24 MB, ≤ 26 MiB budget, 0 MB WebAssembly, 4 production npm packages: `@patdx/kuromoji`, `fflate`, `parse5`, `entities`, with `connect-src 'none'` CSP) plus `out/SHA256SUMS`. Pass `npm run build -- --out <dir>` to write to another directory.
- After verification, `out/furigana.html` is the only file needed to run the editor. Before distributing it, run `shasum -a 256 -c SHA256SUMS` (or `sha256sum -c SHA256SUMS` on Linux) inside `out/` and verify the embedded notices and offline behavior.
- Keep `out/` and `workspace/` generated files and dictionary archives out of Git.

## Test suite and browsers

Run the checks matching your changes:

```sh
npm audit --omit=dev --audit-level=high
npm test
npm run test:corpus
npm run build
npm run test:browser
npm run test:clean
```

- `npm audit --omit=dev --audit-level=high`: audits the 4 production npm dependencies for high-severity advisories.
- `npm test`: runs the Node.js unit and integration tests (`test/*.test.js`).
- `npm run test:corpus`: runs the IPADIC reading corpus and regression checks.
- `npm run test:browser`: **always run `npm run build` before `npm run test:browser`**, because several browser suites open `out/furigana.html` directly and fail immediately if it is missing. Install Chrome and run `npx playwright install webkit` for WebKit. Set `CHROMIUM_EXECUTABLE` or `WEBKIT_EXECUTABLE` when pointing to compatible local binaries.
- `npm run test:clean`: exports tracked files into an isolated directory and rehearses `npm ci`, `npm run build` and verification checks including local-file zero-network and zero-storage checks (requires npm package access and a browser).

After building, run `node test/local-dictionary.browser.js` for a focused check of My dictionary. It also runs as part of `npm run test:browser`. Use synthetic entries to check TXT round trips, exceptions, and independent article and dictionary exports. Keep personal dictionaries out of Git and release assets.

## Automated release and GitHub Pages publication (`vX.Y.Z` tag)

1. Set the matching numeric version in `package.json` and `package-lock.json` on a tested commit on `main`, then commit and push. Wait for the `CI` workflow to pass on that commit before creating and pushing the tag.
2. Create and push the matching SemVer tag:

```sh
git tag vX.Y.Z
git push origin vX.Y.Z
```

3. Pushing the tag triggers the 4-job [Publish editor to Pages](https://github.com/robmar-net/furigana/actions/workflows/pages.yml) workflow ([`.github/workflows/pages.yml`](../.github/workflows/pages.yml)). Under **Settings → Pages**, keep **GitHub Actions** as the source, and under **Settings → Environments → `github-pages` → Deployment branches and tags**, allow both `main` and `v*.*.*` tags.
   - **`build`** (`contents: read`): validates the `vX.Y.Z` tag format, matching versions across `package.json` and `package-lock.json`, commit ancestry on `main`, and the absence of an existing release. It runs `npm audit --omit=dev --audit-level=high`, `npm test`, `npm run test:corpus`, and two deterministic builds verified with `cmp`, `sha256sum --check --strict`, and the embedded version label.
   - **`release`** (`contents: write`): runs in an isolated job without repository checkout or npm, re-verifies the downloaded `release-assets` against the build digest, and creates the GitHub Release with `furigana.html` and `SHA256SUMS` atomically. This is compatible with **GitHub Immutable Releases**; if release creation fails, `deploy` does not run.
   - **`deploy`** (`pages: write`, `id-token: write`, `github-pages` environment): publishes the editor at `index.html` and the essay at `how-furigana-reads/index.html` with `how-furigana-reads/monaka.webp`. It verifies each live file with `curl -fsSL --compressed` against the expected SHA-256 digest. If `release` succeeds (creating the immutable GitHub Release) while `deploy` fails, use **Re-run failed jobs** (or trigger `workflow_dispatch` on `main` with that tag) rather than **Re-run all jobs**, which would fail on the existing release. If the post-deployment check fails, investigate immediately because the site may already be serving updated bytes.
4. After the workflow succeeds, open [GitHub Pages](https://robmar-net.github.io/furigana/) in a fresh tab to check the version label, then run the manual verification below in an empty directory (substituting the released tag). Also verify the sample, pasted source, direct result editing and result copy on desktop and phone.

```sh
tag=v0.5.0
gh release download "$tag" -R robmar-net/furigana -p furigana.html -p SHA256SUMS
shasum -a 256 -c SHA256SUMS
curl -fsSL --compressed https://robmar-net.github.io/furigana/ -o pages.html
shasum -a 256 pages.html
cmp furigana.html pages.html
```

GitHub Pages shares the `robmar-net.github.io` origin with other sites under the same account. The editor does not persist drafts or settings in browser storage. Revisit origin isolation before adding any persistent browser storage.

## GitHub Pages rollback (`workflow_dispatch`)

To roll back GitHub Pages to an earlier published release, open [Publish editor to Pages](https://github.com/robmar-net/furigana/actions/workflows/pages.yml), select **Run workflow** on branch `main`, and enter an existing published release tag (`v0.2.1` or later, which includes `SHA256SUMS` and the embedded version label).

- The [Japanese essay](https://robmar-net.github.io/furigana/how-furigana-reads/) uses the [HTML](how-furigana-reads/index.html) and [illustration](how-furigana-reads/monaka.webp) from the tag for a release and from the selected `main` commit for a manual run. Rolling back the editor keeps the essay available.
- To update just the essay, identify the published tag whose editor SHA-256 matches the current Pages root and run the workflow manually on `main` with that tag. No new release is needed.
- The `verify-rollback` job verifies published (non-draft, non-prerelease) assets from GitHub Releases against their SHA-256 digest and embedded version label before handing off to `deploy`.
- Rollback changes GitHub Pages only; `releases/latest` download links remain unchanged.
- After deployment finishes, repeat the manual `gh release download`, `curl -fsSL --compressed` and `cmp` check above using the target tag.

## Branch policy (`main` vs `legacy`)

- **`main`**: develops and maintains only the single-file editor (`furigana.html`), GitHub Pages, `vX.Y.Z` tags and GitHub Releases.
- **`legacy`**: remains the frozen snapshot (`249a906`) of the hosted edition. If a critical security fix is required for the hosted edition, apply and verify it on `legacy` in a fresh checkout and publish an annotated `legacy-vX.Y.Z` Git tag through GitHub **Tags** only. Never use GitHub Releases or `vX.Y.Z` tags for `legacy`, as those belong exclusively to the single-file editor and Pages. See the [security policy](../SECURITY.md).

© 2026 robmar / Robert Maron · [MIT](../LICENSE)
