#!/usr/bin/env python3
"""Apply the Heltava overlay onto a mozilla-esr128 checkout.

Usage:
  python3 engine/scripts/apply_overlay.py --source /path/to/mozilla-esr128 [--dry-run] [--allow-skeleton]

- Copies engine/gecko/overlay/** over the target tree (paths mirror mozilla-central).
- Appends browser/app/profile/heltava.js into firefox.js between Heltava markers (idempotent).
- Copies the platform-independent mozconfig to $source/heltava-mozconfig.common.
- Writes BUILDINFO.heltava.json (pin, overlay file count, UTC time).
Refuses to run on a target that doesn't look like mozilla-central unless --allow-skeleton
(used by tests with a minimal fake tree). Never modifies this repo.
"""
import argparse, json, shutil, sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OVERLAY = ROOT / "engine/gecko/overlay"
PIN = json.loads((ROOT / "engine/gecko/PINNED_VERSION.json").read_text())
BEGIN, END = "// --- HELTAVA PREFS BEGIN (generated) ---", "// --- HELTAVA PREFS END ---"

def looks_like_mozilla_central(src: Path) -> bool:
    return (src / "mach").exists() and (src / "browser/branding").is_dir() and (src / "browser/app/profile/firefox.js").exists()

def plan(src: Path):
    ops = []
    for f in sorted(OVERLAY.rglob("*")):
        if f.is_file():
            ops.append((f, src / f.relative_to(OVERLAY)))
    return ops

def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--source", required=True)
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--allow-skeleton", action="store_true", help="allow a minimal fake tree (tests only)")
    ap.add_argument("--with-patches", action="store_true", help="also apply engine/gecko/patches/*.patch via git apply (idempotent)")
    a = ap.parse_args()
    src = Path(a.source).expanduser().resolve()
    if not src.exists():
        print(f"error: source dir does not exist: {src}", file=sys.stderr); return 2
    if not looks_like_mozilla_central(src) and not a.allow_skeleton:
        print("error: target does not look like mozilla-central (need mach, browser/branding, browser/app/profile/firefox.js).\n"
              "Fetch the pinned ESR first: engine/build.sh --fetch-only   (or pass --allow-skeleton for skeleton tests)", file=sys.stderr); return 2
    ops = plan(src)
    for f, dest in ops:
        print(("DRY-RUN copy " if a.dry_run else "copy ") + f"{f.relative_to(ROOT)} -> {dest}")
        if not a.dry_run:
            dest.parent.mkdir(parents=True, exist_ok=True); shutil.copy2(f, dest)
    # Idempotent prefs append
    prefs_src = OVERLAY / "browser/app/profile/heltava.js"
    firefox_js = src / "browser/app/profile/firefox.js"
    print(("DRY-RUN prefs-append " if a.dry_run else "prefs-append ") + f"{prefs_src.relative_to(ROOT)} -> {firefox_js}")
    if not a.dry_run and firefox_js.exists():
        text = firefox_js.read_text()
        if BEGIN in text:
            text = text.split(BEGIN)[0].rstrip() + "\n"
        block = f"\n{BEGIN}\n{prefs_src.read_text().rstrip()}\n{END}\n"
        firefox_js.write_text(text.rstrip() + block)
    mc = ROOT / "engine/gecko/mozconfig.common"
    print(("DRY-RUN copy " if a.dry_run else "copy ") + f"{mc.relative_to(ROOT)} -> {src/'heltava-mozconfig.common'}")
    if not a.dry_run:
        shutil.copy2(mc, src / "heltava-mozconfig.common")
        info = {"app": "heltava", "heltavaVersion": "0.11.0-alpha", "geckoPin": PIN, "overlayFiles": len(ops),
                "appliedAtUtc": datetime.now(timezone.utc).isoformat(), "note": "Overlay applied; a Gecko build has not been run by this script."}
        (src / "BUILDINFO.heltava.json").write_text(json.dumps(info, indent=2))
    if a.with_patches:
        import subprocess
        for patch in sorted((ROOT / "engine/gecko/patches").glob("*.patch")):
            rel = patch.relative_to(ROOT)
            if a.dry_run:
                print(f"DRY-RUN patch {rel}"); continue
            def git_apply(*args):
                return subprocess.run(["git", "-C", str(src), "apply", *args, str(patch)], capture_output=True, text=True)
            if git_apply("--reverse", "--check").returncode == 0:
                print(f"patch already applied, skipping: {rel}"); continue
            r = git_apply("--check")
            if r.returncode != 0:
                print(f"error: patch does not apply cleanly: {rel}\n{r.stderr}", file=sys.stderr); return 3
            git_apply(); print(f"patch applied: {rel}")
    print(f"{'DRY-RUN OK' if a.dry_run else 'Overlay applied'}: {len(ops)} files, pin={PIN['esrBranch']} ({PIN['geckoVersion']})")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
