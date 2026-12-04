#!/usr/bin/env bash
# Heltava Gecko build driver. Honest by design: it checks for the real Mozilla
# toolchain and fails loudly without it. It NEVER prints a fake success.
# Usage: ./engine/build.sh [--dry-run] [--fetch-only] [--source DIR] [--platform windows-x64|linux-x64|macos]
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="${HELTAVA_GECKO_SRC:-$ROOT/../mozilla-esr128}"
PLATFORM="linux-x64"; DRY=0; FETCH_ONLY=0
while [ $# -gt 0 ]; do case "$1" in
  --dry-run) DRY=1;; --fetch-only) FETCH_ONLY=1;;
  --source) SRC="$2"; shift;; --platform) PLATFORM="$2"; shift;;
  *) echo "unknown arg: $1" >&2; exit 2;; esac; shift; done

echo "== Heltava Gecko build =="
echo "Pinned source: $(python3 -c "import json;print(json.load(open('$ROOT/engine/gecko/PINNED_VERSION.json'))['sourceHg'])")"
echo "Source dir: $SRC   Platform: $PLATFORM"

check() { command -v "$1" >/dev/null 2>&1 && echo "  ok: $1" || { echo "  MISSING: $1 — $2"; MISSING=1; }; }
MISSING=0
check python3 "install Python 3"
check git "install git (or hg for the canonical ESR repo)"
if [ "$DRY" = 0 ]; then
  check rustc "run ./mach bootstrap in the source tree (installs Rust/clang)"
  check clang "run ./mach bootstrap in the source tree"
fi
DISK_GB=$(df --output=avail -BG "$ROOT" | tail -1 | tr -dc '0-9')
echo "Free disk here: ${DISK_GB}G (Gecko needs 50G+ free; 16G+ RAM recommended)"
if [ "$DRY" = 1 ]; then
  echo "== DRY RUN: validating overlay against a skeleton tree =="
  TMP="$(mktemp -d)"; mkdir -p "$TMP/browser/branding" "$TMP/browser/app/profile"
  touch "$TMP/mach"; echo '// skeleton firefox.js' > "$TMP/browser/app/profile/firefox.js"
  python3 "$ROOT/engine/scripts/apply_overlay.py" --source "$TMP" --dry-run --allow-skeleton
  rm -rf "$TMP"
  echo "Dry run OK. No source was fetched and nothing was compiled."
  exit 0
fi
if [ "$MISSING" = 1 ]; then echo "error: prerequisites missing — see engine/README.md. Nothing was built." >&2; exit 1; fi
if [ ! -f "$SRC/mach" ]; then
  echo "Fetching pinned ESR source (this is several GB)..."
  git clone --branch esr128 --depth 1 https://github.com/mozilla/gecko-dev "$SRC"
fi
(cd "$SRC" && (hg id 2>/dev/null || git rev-parse HEAD) > "$ROOT/engine/gecko/REVISION.lock" || true)
python3 "$ROOT/engine/scripts/apply_overlay.py" --source "$SRC" --with-patches
cp "$ROOT/engine/gecko/mozconfig.$PLATFORM" "$SRC/.mozconfig"
if [ "$FETCH_ONLY" = 1 ]; then echo "Fetch + overlay done. Build with: ./engine/build.sh --source $SRC --platform $PLATFORM"; exit 0; fi
cd "$SRC"
./mach bootstrap --application-choice=browser || { echo "mach bootstrap failed — resolve toolchain issues above." >&2; exit 1; }
./mach build
./mach package
echo "Build finished. Artifacts are under $SRC/obj-heltava-*/dist/ — verify before calling this a Heltava build."
