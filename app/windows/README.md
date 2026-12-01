# app/windows — Heltava Native Preview (Windows .exe)
A genuine native Win32 application (C++/WinHTTP, **no Chromium, no WebView**): sharp/flat
window, tabs, address bar, per-tab history, direct page fetching with readable-text
rendering. It exists so there is a runnable Heltava .exe today; it is **not** the Gecko
browser (no JS/CSS layout/media) and says so in its own UI and version info.
Build: `./build.sh` with LLVM-MinGW → `dist/heltava.exe`. CI builds it on every change
(`.github/workflows/windows-exe.yml`, green since run 46605583667) — download the
`heltava-native-preview-win64` artifact from the Actions tab to run it on Windows.
Note: it has never been executed in this sandbox (no Windows/Wine here) — first-run
feedback from a real Windows machine is the next step. The production `heltava.exe` comes from the Gecko
build (`engine/bootstrap/bootstrap.sh --platform windows-x64`) and replaces this preview.
