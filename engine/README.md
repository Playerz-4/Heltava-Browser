# engine/ — Gecko integration (0.2 skeleton)

**Status: skeleton + build system. Gecko source has NOT been fetched or compiled yet.**
A real build needs a machine with **50 GB+ free disk, 16 GB+ RAM**, and the Mozilla
toolchain (Python, Rust, Clang, platform SDKs; Visual Studio 2022 on Windows) — hours
of compile time. Standard hosted CI runners are not suitable; use a self-hosted runner.

## Layout
- `gecko/PINNED_VERSION.json` — pinned ESR branch (`mozilla-esr128`), exact revision locked after first fetch
- `gecko/mozconfig.*` — common + Windows x64 / Linux x64 / macOS configs (`--with-branding=browser/branding/heltava`, Mozilla updater & telemetry disabled)
- `gecko/overlay/` — files copied over mozilla-central by `scripts/apply_overlay.py`:
  branding (`browser/branding/heltava`), default prefs (`browser/app/profile/heltava.js`),
  Heltava components (`browser/components/heltava`: about pages, chrome CSS, JS modules),
  Heltava Engine search extension (placeholder `.example` endpoint — not for release)
- `scripts/apply_overlay.py` — idempotent overlay applier (validates the target is mozilla-central)
- `build.sh` / `build.ps1` — fetch → overlay → `mach bootstrap` → `mach build` → `mach package`

## Try it (no download, no compile)
```bash
./engine/build.sh --dry-run          # validates overlay application on a skeleton tree
npm run gecko:validate               # structural validation of the skeleton
```
## Real build (on a suitable machine)
```bash
./engine/build.sh --fetch-only --platform windows-x64   # clones pinned ESR + applies overlay
./engine/build.sh --platform windows-x64                # bootstrap + build + package
```
Manual in-tree patch points required after overlay: `browser/components/heltava/ABOUT_PAGES.md`.
