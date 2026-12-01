@echo off
REM One-click launcher: removes the Windows "downloaded from the internet"
REM block (Mark of the Web) from heltava.exe, then starts it.
REM NOTE: if Microsoft Defender quarantined the exe (check Windows Security >
REM Protection history), Unblock cannot help - allow it there first, or the
REM app must be code-signed (see docs/SIGNING.md).
cd /d %~dp0
powershell -NoProfile -Command "Unblock-File -LiteralPath '%~dp0heltava.exe'"
start "" "%~dp0heltava.exe"
