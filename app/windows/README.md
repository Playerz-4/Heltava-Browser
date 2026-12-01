# app/windows — Heltava Native Preview (Windows .exe)
A genuine native Win32 application (C++/WinHTTP, **no Chromium, no WebView**): sharp/flat
window, tabs, address bar, per-tab history, direct page fetching with readable-text
rendering. It exists so there is a runnable Heltava .exe today; it is **not** the Gecko
browser (no JS/CSS layout/media) and says so in its own UI and version info.
Build: `./build.sh` with LLVM-MinGW → `dist/heltava.exe` (also built by CI, see
`.github/workflows/windows-exe.yml`). The production `heltava.exe` comes from the Gecko
build (`engine/bootstrap/bootstrap.sh --platform windows-x64`) and replaces this preview.
