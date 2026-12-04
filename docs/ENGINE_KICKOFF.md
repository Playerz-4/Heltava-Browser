# Browser engine — kickoff (started 2026-12-02)

## Why this exists
The Windows preview (`app/windows`) renders pages as readable text: no
JavaScript engine, no CSS layout, no media. Modern sites (GitHub, YouTube,
anything app-like) cannot work there — that is an engine limitation, not a
bug to patch. The real Heltava browser **is** the Gecko build
(`engine/gecko`, pinned `mozilla-esr128` 128.0 @ 7fb6801d): JavaScript,
CSS, media, and the Heltava chrome/about pages already written for it.

## Where we are today
- Overlay + patches 0001–0003 validated against the real ESR128 sparse tree.
- mozconfigs, branding, `HeltavaPrefs`/`HeltavaSetup`/`HeltavaExt` modules,
  in-tree theme, and real about: pages are written and test-covered
  (`npm run gecko:validate`, `engine/build.sh --dry-run` pass).
- One-command bootstrap kit exists: `engine/bootstrap/`
  (`check_env.py`, `bootstrap.ps1`/`.sh`).
- The sandbox this project is developed in **cannot compile Gecko**
  (2026-12-02 check: 19.1 GB free disk / 3.8 GB RAM vs 60 GB+ / 8 GB+
  minimum, 16 GB+ recommended). No build has been faked; CI smoke-tests
  the native preview instead.

## Phase E1 — first compile (the only blocker is a machine)
Machine: Windows 11 (or Linux), 60 GB+ free disk (100 GB+ comfortable),
16 GB+ RAM, 8+ cores preferred. First build takes roughly 1–4 hours.
Commands (from the repo root, PowerShell on Windows):

    python engine/bootstrap/check_env.py     # must say ready (warn items OK)
    .\engine\bootstrap\bootstrap.ps1         # fetch -> overlay -> mach bootstrap -> build -> package

Success criteria, in order:
1. `mach build` completes and produces a runnable `heltava.exe` from the
   Gecko tree (not the native preview).
2. It launches and opens `about:heltava-home` with the Heltava theme.
3. https://github.com loads, scrolls, and accepts input (JS + CSS sanity).
4. Record build time/machine in BUILD-REPORT and attach the artifact to a
   GitHub release (self-signed by the same CI route until a trusted
   signing route exists).

## Phase E2 — make it the product
- Point the release pipeline at the Gecko artifact (replacing the native
  preview as the download; the preview stays in-tree as a lightweight
  fallback until E2 ships).
- Wire the in-tree `about:heltava-setup` first-run flow + session restore
  (already implemented in the overlay) and QA it on the compiled build.
- Tab UI parity: the shell UI tokens (`interface/css`) and the native
  preview's new tab strip/setup choices are the design reference.

## Explicitly not doing
- No embedded Chromium/WebView2 "engine" — Heltava is Gecko-based by
  design, and modern-site support comes from the real build, not a
  shortcut that changes what the browser is.
