# Gecko Integration Plan (read before claiming any engine work)

## Current status: 0.2 skeleton implemented AND validated against the real ESR128 tree (sparse checkout @ 7fb6801, 2026-12-01): overlay (45 files) + real git patch apply cleanly, prefs append is idempotent. NOT compiled.
Done: pinned mozilla-esr128, platform mozconfigs, `browser/branding/heltava` overlay,
default prefs, `browser/components/heltava` skeleton (about pages, chrome CSS, JS modules),
Heltava Engine search-extension skeleton, `apply_overlay.py` + `build.sh/.ps1`, manual
self-hosted GitHub Actions workflow (`.github/workflows/gecko.yml`), dry-run validation in CI.
Next (needs a suitable build machine): `./engine/build.sh --fetch-only` then `--platform …`,
record the real revision in `engine/gecko/REVISION.lock`, complete `ABOUT_PAGES.md` patch points.

## Why a mozilla-central fork
Gecko is not distributed as a stable embeddable desktop SDK. Shipping a Gecko browser means
building mozilla-central (as Firefox, LibreWolf, Zen etc. do) and replacing branding/UI.

## Phases
1. **0.1 Alpha (now)** — Interface prototype in HTML/CSS/JS (Firefox-UI-compatible tech), tab/
   settings/setup/account/extension designs, test harness, CI. No Gecko binary.
2. **0.2 (skeleton done, build pending)** — Establish the build: clone mozilla-central (pinned ESR revision), `mach bootstrap`
   on Windows x64 (Visual Studio toolchain, ~30 GB+ disk, hours of build time), produce a stock
   unbranded build (`--enable-application=browser`, Mozilla branding off) in CI with caching.
   Prerequisite: dedicated build machine/runner — a laptop-class CI job cannot do this reliably.
3. **0.3** — Branding & identity: `browser/branding/heltava/` (names, icons, no Mozilla/Firefox
   marks), default preferences (`browser/app/profile/`), Heltava default search plugin pointing
   at the Heltava Engine endpoint (when it exists).
4. **0.4** — Port this prototype's chrome into `browser/components/` (custom `browser.xhtml`
   panels for settings, account, extension manager), wire real tabbrowser/sessionstore,
   downloads (`Downloads.jsm`), and permissions UI.
5. **0.5 Beta** — `.helx` runtime on top of WebExtensions APIs (scoped permissions), updater via
   Mozilla's update mechanism with Heltava's own AUS endpoint + signed MARs, sync via a
   self-hosted account server (see ACCOUNT_SYSTEM.md).
6. **1.0 Stable** — Signed Windows installer, update channels live, Linux/macOS builds.

## Risks / non-goals
- Never claim an "independent rendering engine": Heltava uses Gecko, MPL-2.0, and says so.
- Tracking upstream ESR rebases is ongoing work; keep Heltava patches small and upstreamable.
- Until 0.2 completes, all "browser" behaviour in this repo is prototype behaviour.
