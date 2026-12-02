# .helx Extension Format (spec v1 — parser, install flow, and declarative customization implemented; JS runtime not implemented)

**Implemented:** ZIP package parser (`extensions/helx-package.js`, browser+Node, tested against
`extensions/samples/sample.helx` and `extensions/samples/midnight-neon.helx`), manifest
validation, permission-consent install into the registry (prototype), and **declarative
customization** (below). **Not implemented:** executing extension JavaScript anywhere —
`background`/page scripts never run; packages customize the browser with data, not code.

A `.helx` file is a ZIP archive: `manifest.json` at root + resources + `icon.svg|png`.
```json
{ "manifest_version": 1, "name": "Tab Sleeper", "version": "1.2.0", "developer": "Heltava Labs",
  "description": "...", "permissions": ["tabs"], "background": "background.js", "icon": "icon.svg" }
```
Rules: semver required; permissions from an explicit allowlist only (`activeTab, tabs, bookmarks,
history, downloads, clipboardRead/Write, storage, notifications`) — no unrestricted host access;
unknown permissions fail validation (`extensions/manifest.js`, unit-tested).

## Customization (ultra UI customization — no code, no permissions needed)
A manifest may add a `customization` block. While the extension is **enabled**, the shell
applies it on top of the user's settings; disabling/uninstalling reverts everything.
Validation/normalization/sanitizing: `extensions/customization.js` (unit-tested).

```json
"customization": {
  "theme":   { "accent": "#ff2ea6", "bg": "#08080f", "surface": "#10101c", "text": "#f4f0ff",
               "radius": 10, "tabWidth": 200, "fontSize": 14, "fontFamily": "mono",
               "compact": false, "tabPosition": "top" },
  "css": "theme.css",
  "ui": {
    "hero":  { "title": "Heltava Neon", "tagline": "Your browser. Your colours." },
    "toolbarButtons": [ { "id": "neon-store", "label": "Extension Store", "icon": "🛍", "url": "heltava://store" } ],
    "homeShortcuts":  [ { "title": "GitHub", "url": "https://github.com/", "icon": "🐙" } ]
  }
}
```
- **theme**: any of the shell's colour tokens (`accent, bg, surface, surface2, surface3, border,
  borderSoft, text, muted, hover, active, input, danger, ok` — hex only) plus layout
  (`radius` 0–16, `tabWidth` 90–320, `fontSize` 11–20, `fontFamily` system|serif|mono,
  `compact`, `tabPosition` top|bottom). Maps to the CSS variables in `interface/css/heltava.css`.
- **css**: a bare `.css` filename inside the package. It may restyle the whole shell UI, but is
  sanitized at install: `@import`/`@charset` removed, every `url(...)` replaced with `none`
  (no remote fonts/images/tracking beacons), `javascript:`/`expression()`/`behavior` stripped,
  `<style>`/`<script>` breakouts removed, 64 KB cap.
- **ui.toolbarButtons**: up to 8 buttons (slug id, ≤24-char label, 1–4 char icon/emoji,
  `http(s)://` or `heltava://` URL) added to the toolbar.
- **ui.homeShortcuts**: up to 12 tiles added to the home page.
- **ui.hero**: home-page title (≤40 chars) and tagline (≤90 chars).
- The install consent dialog lists every change in plain language (`customizationSummary`).
- Multiple enabled packs stack in install order; later packs win conflicting tokens.

Working demo: `extensions/samples/midnight-neon.helx` (source in
`extensions/samples/midnight-neon/`) — zero permissions, pure customization.

Production runtime will build on Gecko WebExtensions APIs with per-permission user consent at
install time, disable/uninstall/update support, and a developer mode for unsigned local packages.
Store: catalog JSON + packages hosted in a public GitHub repository initially; store entries
that need code execution must show "not installable" until the runtime exists.
