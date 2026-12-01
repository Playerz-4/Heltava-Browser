# app/windows — Heltava Native Preview (Windows .exe)
A genuine native Win32 application (C++/WinHTTP, **no Chromium, no WebView**) styled
after the Heltava shell UI: dark charcoal, sharp corners, flat buttons. It is **not**
the Gecko browser (no JS/CSS layout/media) and says so in its own UI/version info.

Features: tabs (+/×, Ctrl+T/W/L), per-tab history, address/search bar, readable-text
page rendering, **Heltava home screen** (wordmark, search box, **pinned bookmark
tiles** — ☆ Pin button or Ctrl+D, × removes; pins persist in
`%LOCALAPPDATA%\Heltava\pins.txt`), and **working search**: the Heltava Engine dev
backend (`node search/backend/server.mjs`, API on `127.0.0.1:8788`) is used when
running; otherwise a DuckDuckGo HTML fallback is used and labelled as such in the
status bar. Search results open on double-click/Enter.

Build: `./build.sh` (LLVM-MinGW) or `build-msvc.bat` (MSVC, primary) →
`dist/heltava.exe`. CI builds both on every change (`.github/workflows/windows-exe.yml`)
and attaches the exe to tagged GitHub Releases. Code-signing status and the reason
unsigned builds can be blocked by Windows are documented in `docs/SIGNING.md`;
if Windows blocks the launch, see `TROUBLESHOOT.txt` (also inside the release zip).
The production `heltava.exe` comes from the Gecko build (`engine/bootstrap`) and
replaces this preview.
