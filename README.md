<p align="center"><img src="docs/icon.png" width="128" alt="Rich Quick Look icon"></p>

# Rich Quick Look

Quick Look previews for **reStructuredText** (`.rst`, `.rest`) and **Markdown** (`.md`, `.markdown`, …) on macOS.
Select a file in Finder, press <kbd>Space</kbd>, and see the rendered document instead of raw text.

![Rich Quick Look: from raw RST to a rendered preview](docs/preview.svg)

## Features

| | Markdown | reStructuredText |
|---|---|---|
| Headings, emphasis, inline code, links, auto-links | ✅ | ✅ |
| Nested / ordered / task lists | ✅ | ✅ (plus definition, field and option lists, line blocks) |
| Tables | ✅ GFM | ✅ grid (with row/column spans), simple, `csv-table`, `list-table` |
| Code blocks with syntax colours | ✅ | ✅ `code-block`, `code`, `literalinclude`, literal blocks |
| Admonitions / callouts | ✅ `> [!NOTE]` | ✅ `note`, `warning`, `admonition`, `versionadded`, … |
| Footnotes | ✅ | ✅ numbered, auto-numbered `[#]_`, citations |
| Images (local, remote, SVG) | ✅ | ✅ `image`, `figure`, substitutions |
| Front matter / docinfo | ✅ YAML table | ✅ field lists |
| Roles, TOC, `include`, Sphinx `py:` directives | | ✅ |
| Light and dark theme | ✅ | ✅ |

Images are embedded into the preview as `data:` URIs: relative paths are resolved next to the document, remote images (README badges) are fetched with a 4 s timeout.

## Download and install from a release (no build needed)

1. Open the [**Releases** page](https://github.com/netitbe/quicklook-rst-markdown/releases/latest) and download `Rich-Quick-Look.zip` from the latest release.
2. Unzip it, then in Terminal (in the folder containing the app) remove the download quarantine flag and move the app to your Applications folder:

   ```sh
   xattr -cr "Rich Quick Look.app"
   mkdir -p ~/Applications && mv "Rich Quick Look.app" ~/Applications/
   ```

   The build is universal (Apple Silicon + Intel) and ad-hoc signed, **not notarised**, so macOS Gatekeeper blocks it until the quarantine flag is removed. Alternatively, right-click the app › **Open** the first time.
3. Launch the app once (`open ~/Applications/"Rich Quick Look.app"`). This registers the extension with macOS.
4. Enable it: click **Open Extension Settings…** in the app, then switch on *Rich Quick Look Preview* under Quick Look (macOS 14: System Settings › Privacy & Security › Extensions › Quick Look).
5. Reset the Quick Look cache: `qlmanage -r && qlmanage -r cache`, then select a `.rst` or `.md` file in Finder and press <kbd>Space</kbd>.

If another Quick Look plugin (e.g. QLMarkdown) handles `.md`, disable it in the same settings pane: macOS only uses one.

Or build it yourself:

## Install

Requirements: macOS 12+ and the Xcode Command Line Tools (`xcode-select --install`). Full Xcode is not needed.

```sh
git clone https://github.com/netitbe/quicklook-rst-markdown.git && cd quicklook-rst-markdown
./build.sh --install
```

This builds a universal app, ad-hoc signs it, copies it to `~/Applications/Rich Quick Look.app` and registers the extension.
If previews do not show up:

1. Open the app once and click **Open Extension Settings…**, then enable *Rich Quick Look Preview* under Quick Look.
2. Run `qlmanage -r && qlmanage -r cache`.

`./build.sh --dist` builds the zip in `dist/` (git-ignored; attach it to a GitHub release).

Uninstall: delete `~/Applications/Rich Quick Look.app`, then `qlmanage -r`.

## How it works

Old-style `.qlgenerator` plugins no longer work on current macOS. This project uses a **Quick Look Preview Extension** (`.appex`) embedded in a small host app.

```
Extension/PreviewProvider.swift     QLPreviewProvider: returns an HTML reply for the file
Extension/DocumentRenderer.swift    loads the JS in JavaScriptCore, renders, wraps in a page with CSS
Extension/ImageInliner.swift        turns every <img src> into a data: URI
Resources/rst.js                    reStructuredText renderer (written for this project)
Resources/marked.js + render.js     Markdown via marked, plus footnotes, alerts, front matter, sanitising
Resources/hl.js                     small syntax highlighter
Resources/style.css                 GitHub-like theme, light/dark
App/                                host app (needed so macOS registers the extension) + UTI declarations
build.sh                            builds with swiftc only, bundles, signs, installs
tools/make-icon.swift               draws the app icon (regenerates Resources/AppIcon.icns)
```

The extension is sandboxed but carries a read-only exception for `/` (so it can load images and `include`d files that sit next to the previewed file) and the network-client entitlement (for remote images). That rules out the App Store; it is fine for local use.

## Publishing a release (maintainers)

Current version: **1.0b1** (set in `App/Info.plist` and `Extension/Info.plist`; keep both in sync with the git tag).

```sh
./build.sh --dist                      # builds dist/Rich-Quick-Look.zip
shasum -a 256 dist/Rich-Quick-Look.zip # optional: put the checksum in the release notes
git tag -a v1.0b1 -m "Rich Quick Look 1.0b1" && git push origin v1.0b1
gh release create v1.0b1 dist/Rich-Quick-Look.zip --prerelease --title "Rich Quick Look 1.0b1" --notes "First beta: Quick Look previews for reStructuredText and Markdown."
```

## Troubleshooting

- **`.rst` files are not previewed.** macOS assigns a file type to `.rst` that depends on the apps you have installed. Check it with `mdls -name kMDItemContentType file.rst` and add the result to `QLSupportedContentTypes` in `Extension/Info.plist`, then rebuild. (`org.python.restructuredtext` is already listed.)
- **Another Quick Look plugin wins.** Remove it or disable it in System Settings.
- **Debug the output** without Quick Look: render a page headlessly by compiling `DocumentRenderer.swift` and `ImageInliner.swift` into a tiny CLI, or test `Resources/*.js` in Node (`RST.render(text)` / `renderDocument("md", text)`).

## Limitations

- The RST renderer is not docutils: it covers common constructs and Sphinx directives, but unknown directives are shown as a labelled box, `raw` is dropped, and math is displayed as plain text.
- Preview is capped at 4 MB of text per file.
- Signed ad-hoc only. Distributing a build to other Macs requires signing with your own Developer ID and notarising.

## Samples

`Samples/sample.rst` and `Samples/sample.md` exercise most features.

## License

Copyright (C) 2026 Netitbe
Copyright (C) 2026 Laurent Lasudry <laurent@netitbe.be>

GNU General Public License v2.0 (GPL-2.0-only), see `LICENSE`. Bundles [marked](https://github.com/markedjs/marked) (MIT, GPL-compatible), see `THIRD_PARTY.md`.
