#!/usr/bin/env bash
# Heltava build-machine bootstrap (Linux/macOS; Windows: bootstrap.ps1).
# Turns a suitable fresh machine into a Heltava build:
#   1. environment check (check_env.py)   2. fetch pinned ESR source (full clone)
#   3. apply Heltava overlay + patches    4. ./mach bootstrap (toolchain)
#   5. ./mach build + package             6. collect artifacts + signed manifest + report
# Usage: ./engine/bootstrap/bootstrap.sh [--check-only] [--fetch-only] [--skip-build]
#        [--source DIR] [--platform linux-x64|macos|windows-x64] [--sign-key key.pem]
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SRC="${HELTAVA_GECKO_SRC:-$ROOT/../mozilla-esr128}"
CHECK_ONLY=0; FETCH_ONLY=0; SKIP_BUILD=0; SIGN_KEY=""
PLATFORM="linux-x64"; [ "$(uname -s)" = "Darwin" ] && PLATFORM="macos"
while [ $# -gt 0 ]; do case "$1" in
  --check-only) CHECK_ONLY=1;; --fetch-only) FETCH_ONLY=1;; --skip-build) SKIP_BUILD=1;;
  --source) SRC="$2"; shift;; --platform) PLATFORM="$2"; shift;; --sign-key) SIGN_KEY="$2"; shift;;
  *) echo "unknown arg: $1" >&2; exit 2;; esac; shift; done

case "$PLATFORM" in
  windows-x64) MOZCFG="mozconfig.windows-x64"; OBJDIR="obj-heltava-win64";;
  macos) MOZCFG="mozconfig.macos"; OBJDIR="obj-heltava-macos";;
  *) MOZCFG="mozconfig.linux-x64"; OBJDIR="obj-heltava-linux64";;
esac

echo "== Heltava bootstrap =="
echo "Source: $SRC | Platform: $PLATFORM | mozconfig: $MOZCFG"
if ! python3 "$ROOT/engine/bootstrap/check_env.py"; then
  [ "$CHECK_ONLY" = 1 ] && exit 1
  echo "error: this machine is not ready to build Gecko. Fix the FAIL items (docs/BUILD_MACHINE.md). Nothing was fetched or built." >&2; exit 1
fi
[ "$CHECK_ONLY" = 1 ] && { echo "Environment OK. Re-run without --check-only to fetch and build."; exit 0; }

START=$(date +%s)
if [ ! -f "$SRC/mach" ]; then
  echo "Fetching pinned ESR source (full clone — tens of GB, be patient)..."
  git clone --branch esr128 https://github.com/mozilla/gecko-dev "$SRC"
fi
(cd "$SRC" && git rev-parse HEAD > "$ROOT/engine/gecko/REVISION.lock")
{
  echo "# Recorded by bootstrap from the fetched tree (was validated-sparse in 0.2)."
  echo "# Full-source fetch by engine/bootstrap/bootstrap.sh — see BUILD-REPORT.md after a build."
} >> "$ROOT/engine/gecko/REVISION.lock"

python3 "$ROOT/engine/scripts/apply_overlay.py" --source "$SRC" --with-patches
cp "$ROOT/engine/gecko/$MOZCFG" "$SRC/.mozconfig"
cp "$ROOT/engine/gecko/mozconfig.common" "$SRC/heltava-mozconfig.common"
[ "$FETCH_ONLY" = 1 ] && { echo "Fetch + overlay done. Build later with: ./engine/bootstrap/bootstrap.sh --source $SRC --platform $PLATFORM"; exit 0; }

cd "$SRC"
./mach bootstrap --application-choice=browser --no-interactive
if [ "$SKIP_BUILD" = 0 ]; then
  ./mach build
  ./mach package
  DIST="$ROOT/heltava-dist"; rm -rf "$DIST"; mkdir -p "$DIST"
  cp -r "$SRC/$OBJDIR/dist/"* "$DIST/" 2>/dev/null || { echo "error: no artifacts under $SRC/$OBJDIR/dist — build did not complete." >&2; exit 1; }
  SIGN_ARGS=""; [ -n "$SIGN_KEY" ] && SIGN_ARGS="--key $SIGN_KEY"
  node "$ROOT/packaging/release.mjs" manifest --dir "$DIST" --version "$(node -p "require('$ROOT/package.json').version")" --channel nightly --out "$DIST/release-manifest.json" $SIGN_ARGS
  {
    echo "# Heltava build report"; echo
    echo "- Date: $(date -u +%FT%TZ)"; echo "- Platform: $PLATFORM"; echo "- Duration: $(( $(date +%s) - START ))s"
    echo "- Source revision: $(git rev-parse HEAD)"; echo "- Artifacts: $DIST (see release-manifest.json)"
  } > "$ROOT/BUILD-REPORT.md"
  echo "Build complete. Artifacts + release manifest in $DIST; report in BUILD-REPORT.md"
else
  echo "Toolchain bootstrapped and overlay applied. Skipped build (--skip-build)."
fi
