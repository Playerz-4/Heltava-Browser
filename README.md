# Heltava Browser

**Your browser. Your experience.**

A sharp, flat, independently-designed desktop browser built on **Gecko** (Mozilla's engine,
MPL-2.0) — not Chromium, and not a Firefox reskin. Heltava has its own interface, settings,
search engine (**Heltava Engine** — traditional results, no AI answers), extension format
(**`.helx`**), account system (**Heltava Account**) and update infrastructure.

> ### ⚠ Status: 1.3.0 Alpha — Native Preview exe (Windows) with shell-UI home, pinned bookmarks, working search; Gecko build pending build machine
> This release is the browser **shell**: window, tabs, toolbar, omnibox, homepage, settings,
> themes, setup wizard and account UI, built in vanilla HTML/CSS/JS — the same technology as
> Firefox's own UI, so it ports directly into the future mozilla-central fork.
> **Gecko is not integrated yet and no Gecko binary is built here.** Web pages in this prototype
> load in an iframe viewport (with its limits, labelled in-app). The staged plan is in
> [`docs/GECKO_INTEGRATION_PLAN.md`](docs/GECKO_INTEGRATION_PLAN.md). We will never claim an
> independently developed rendering engine — Heltava uses Gecko and says so.

## Build the real (Gecko) browser — skeleton
```bash
./engine/build.sh --dry-run     # validate the mozilla-central overlay (no download/compile)
npm run gecko:validate          # structural tests for the fork skeleton
# On a suitable build machine (50GB+ disk, 16GB+ RAM, Mozilla toolchain):
./engine/build.sh --fetch-only --platform windows-x64
./engine/build.sh --platform windows-x64
```
See `engine/README.md`. No Gecko binary exists yet — the dry run says so, and so do we.

## Run the prototype
```bash
npm start          # node server.mjs → http://localhost:8000 (UI + dev browsing proxy: pages load via /proxy so iframe-blocking sites still open; Reader view + in-page find included)
npm test           # node --test (7 unit tests: settings, search, .helx validator, updater)
```
No dependencies, no build step. First launch opens **Heltava Setup** (8 steps: Welcome →
Appearance → Search → Account → Import → Toolbar → Privacy → Finish). Restart it any time in
Settings → General. Press `?` — actually just explore: `Ctrl+T/W/L/D`, `Ctrl+Shift+P` (private tab),
right-click tabs for pin/duplicate/custom colours.

## What's implemented vs. placeholder (honest table)
| Area | 0.1 status |
|---|---|
| Tab bar (new/close/duplicate/pin/drag-reorder/context menu/colours) | ✅ Prototype |
| Toolbar, omnibox w/ autocomplete (history+bookmarks), bookmarks | ✅ Prototype |
| Homepage, Heltava Engine search page | ✅ Frontend · ⚠ demo index only, backend not connected |
| Dark/Light/System themes, accents, compact mode, tab position/width | ✅ Prototype |
| Settings (Appearance/Tabs/Toolbar/Homepage/Search/Privacy/Advanced) | ✅ Prototype (persisted locally) |
| Heltava Setup wizard (8 screens, progress, keyboard, resumable draft) | ✅ Prototype |
| Heltava Account UI (welcome/register/login/dashboard) | ✅ UI · ⚠ local **mock auth only** (salted hash, labelled; no server — see `docs/ACCOUNT_SYSTEM.md`) |
| Download manager | ✅ Pause/resume/cancel · ⚠ simulated transfers (no files written) |
| Extension Manager / Store | ✅ Registry & catalog UI · ❌ runtime not implemented — Install disabled, not faked |
| `.helx` format + manifest validator | ✅ Spec + tested validator |
| Updater (Stable/Beta/Nightly, semver) | ✅ Logic · ❌ no update endpoint configured |
| Private browsing | ✅ Private tabs (no history) · Full private windows need Gecko |
| Tracking protection, permissions, HTTPS, credential store | 📐 Designed (`docs/PRIVACY_AND_SECURITY.md`) — Gecko-build features |
| **Gecko engine** | 🧱 **Fork skeleton built** (`engine/`: pinned ESR128, mozconfigs, branding/prefs/component overlay, real about: patch — **validated against the real esr128 tree** @ 7fb6801) · ❌ not compiled — needs a 50GB+/16GB+ build machine, `./engine/build.sh` |

## Design language
Sharp & flat: ≤2px corner radius, 1px borders, compact toolbars, no gradients, no bloated
controls. Dark charcoal default + Light + System themes and custom accent colours.

## Code signing policy
Windows code signing for this project is provided by the SignPath Foundation:
**Free code signing provided by SignPath.io, certificate by SignPath Foundation.**
Windows builds are Authenticode-signed in CI via SignPath once activation
completes (application status: pending). Interim: releases may be
**self-signed** with the project's own certificate (`docs/SELF_SIGNING.md`) —
a stable identity, but not Microsoft-trusted, and CI labels it as such; until
any route is configured, releases are unsigned and CI says so on every build
(details: `docs/SIGNING.md`).

- **What gets signed:** `heltava.exe`, `heltava-test.exe`, and
  `heltava-core.exe` in the `heltava-win64.zip` GitHub Release asset — only binaries built by
  `.github/workflows/windows-exe.yml` from a release tag of this repository.
  Local/hand-built binaries are never signed or distributed as releases.
- **Verification:** after signing, CI runs `Get-AuthenticodeSignature` and fails
  the build if the status is not `Valid`, so no configured release can ship unsigned.
- **Team roles:** Authors (commit access), Reviewers (all external PRs reviewed
  before merge), and Approvers (each SignPath release-signing request approved
  by hand) — currently all held by the repository owner, Playerz-4.
- **Privacy:** Heltava transfers no information to other networked systems unless
  the user explicitly requests it (opening pages/searches they type). Details:
  `docs/PRIVACY_AND_SECURITY.md`.

## Architecture & docs
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — stack decision (why a mozilla-central fork, why not Electron/Tauri/CEF)
- [`docs/GECKO_INTEGRATION_PLAN.md`](docs/GECKO_INTEGRATION_PLAN.md) · [`docs/ROADMAP.md`](docs/ROADMAP.md)
- [`docs/EXTENSION_FORMAT.md`](docs/EXTENSION_FORMAT.md) · [`docs/SEARCH_ENGINE.md`](docs/SEARCH_ENGINE.md)
- [`docs/ACCOUNT_SYSTEM.md`](docs/ACCOUNT_SYSTEM.md) · [`docs/PRIVACY_AND_SECURITY.md`](docs/PRIVACY_AND_SECURITY.md)

Modules: `browser/ core/ engine/ interface/ accounts/ settings/ extensions/ downloads/ search/
updater/ resources/ tests/` — each feature folder carries its own README with its true status.

CI (`.github/workflows/`): unit tests on Ubuntu + Windows and a prototype zip artifact.
There is deliberately **no Gecko build job yet** — compiling Gecko requires a mozilla-central
checkout and `mach` toolchain that must be established first (Roadmap 0.2).

## Licence
Heltava's original code: MIT (`LICENSE`). Future Gecko-derived components remain MPL-2.0.
No Firefox/Mozilla branding is used anywhere.
