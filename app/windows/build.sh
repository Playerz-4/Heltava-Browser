#!/usr/bin/env bash
# Cross-compile the Heltava Native Preview (Windows x64 .exe) with LLVM-MinGW.
# Toolchain: $LLVM_MINGW_HOME/bin or x86_64-w64-mingw32-g++ on PATH.
# On GitHub Actions the windows-exe workflow downloads llvm-mingw automatically.
set -euo pipefail
cd "$(dirname "$0")"
CXX="${CXX:-x86_64-w64-mingw32-g++}"
WINDRES="${WINDRES:-x86_64-w64-mingw32-windres}"
command -v "$CXX" >/dev/null || { echo "error: $CXX not found — install LLVM-MinGW (https://github.com/mstorsjo/llvm-mingw) or set CXX." >&2; exit 1; }
mkdir -p ../../dist
"$WINDRES" app.rc -O coff -o app_res.o
"$CXX" -O2 -mwindows -municode -static -std=c++17 -o ../../dist/heltava.exe src/main.cpp app_res.o -lwinhttp -lcomctl32
"$CXX" -O2 -mwindows -municode -static -std=c++17 -o ../../dist/heltava-test.exe src/main_test.cpp
"$CXX" -O2 -mwindows -municode -static -std=c++17 -o ../../dist/heltava-core.exe src/main_core.cpp app_res.o -lwinhttp -lcomctl32
echo "Built: dist/heltava.exe ($(du -h ../../dist/heltava.exe | cut -f1)) — native preview, NOT the Gecko build."
