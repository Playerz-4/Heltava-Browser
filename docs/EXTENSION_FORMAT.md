# .helx Extension Format (spec v1 — parser + install flow implemented in prototype; Gecko runtime Phase 5)

**Implemented (0.5):** ZIP package parser (`extensions/helx-package.js`, browser+Node, tested against `extensions/samples/sample.helx`), manifest validation, permission-consent install into the registry (prototype), and the in-tree runtime bridge design (`HeltavaExt.sys.mjs`: validate → consent → AddonManager install). **Not implemented:** executing extension code anywhere — registry entries never run, in prototype or in-tree, until the runtime is wired and verified on a compiled build.
A `.helx` file is a ZIP archive: `manifest.json` at root + code/resources + `icon.svg|png`.
```json
{ "manifest_version": 1, "name": "Tab Sleeper", "version": "1.2.0", "developer": "Heltava Labs",
  "description": "...", "permissions": ["tabs"], "background": "background.js", "action": {} }
```
Rules: semver required; permissions from an explicit allowlist only (`activeTab, tabs, bookmarks,
history, downloads, clipboardRead/Write, storage, notifications`) — no unrestricted host access;
unknown permissions fail validation (`extensions/manifest.js`, unit-tested). Production runtime
will build on Gecko WebExtensions APIs with per-permission user consent at install time,
disable/uninstall/update support, and a developer mode for unsigned local packages.
Store: catalog JSON + packages hosted in a public GitHub repository initially; the store UI
must show "not installable" until the runtime exists (as it does in 0.1).
