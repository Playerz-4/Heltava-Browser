#!/usr/bin/env python3
"""Heltava build-environment checker. Pure evaluation (unit-tested) + real gathering.
Usage: python3 engine/bootstrap/check_env.py [--json]  -> exit 0 if ready, 1 if not.
'Required' failures block a build; 'recommended' items are warnings (mach bootstrap
can install Rust/Clang itself, so their absence is not fatal)."""
import json, os, platform, shutil, sys

REQUIRED_DISK_GB = 60      # source (~25GB full) + objdir + artifacts, with headroom
REQUIRED_RAM_GB = 8        # below this, linking Gecko reliably OOMs
RECOMMENDED_RAM_GB = 16
RECOMMENDED_CORES = 4

def evaluate(env):
    checks = []
    def add(name, ok, level, detail): checks.append({"name": name, "ok": bool(ok), "level": level, "detail": detail})
    add("disk-free", env["diskFreeGB"] >= REQUIRED_DISK_GB, "required", f"{env['diskFreeGB']}GB free, need {REQUIRED_DISK_GB}GB+")
    add("ram", env["ramGB"] is not None and env["ramGB"] >= REQUIRED_RAM_GB, "required", f"{env['ramGB']}GB RAM (recommended {RECOMMENDED_RAM_GB}GB+)")
    if env["ramGB"] is not None and REQUIRED_RAM_GB <= env["ramGB"] < RECOMMENDED_RAM_GB:
        add("ram-recommended", False, "recommended", "builds will be slow / may swap")
    add("cpu-cores", env["cores"] >= RECOMMENDED_CORES, "recommended", f"{env['cores']} cores")
    add("git", env["tools"].get("git"), "required", "git is required to fetch gecko-dev")
    add("python3", env["tools"].get("python"), "required", "python3 is required by mach and tooling")
    add("rustc", env["tools"].get("rustc"), "recommended", "missing Rust is OK: ./mach bootstrap installs it")
    add("clang", env["tools"].get("clang"), "recommended", "missing Clang is OK: ./mach bootstrap installs it")
    if env["platform"] == "windows":
        add("visual-studio", env.get("vsInstalled"), "recommended", "VS2022 + Windows SDK: mach bootstrap guides installation on Windows")
    ready = all(c["ok"] for c in checks if c["level"] == "required")
    return {"ready": ready, "checks": checks, "env": env}

def _ram_gb():
    try:
        return round(os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES") / 1024**3, 1)
    except Exception:
        return None

def gather(target="."):
    plat = "windows" if sys.platform.startswith("win") else "macos" if sys.platform == "darwin" else "linux"
    vs = None
    if plat == "windows":
        vswhere = r"C:\Program Files (x86)\Microsoft Visual Studio\Installer\vswhere.exe"
        vs = os.path.exists(vswhere)
    return {
        "platform": plat,
        "diskFreeGB": round(shutil.disk_usage(target).free / 1024**3, 1),
        "ramGB": _ram_gb(),
        "cores": os.cpu_count() or 1,
        "tools": {t: bool(shutil.which("git") if t == "git" else shutil.which(t)) for t in ["git", "python", "rustc", "clang"]},
        "vsInstalled": vs,
        "system": platform.platform(),
    }

def main():
    report = evaluate(gather())
    if "--json" in sys.argv:
        print(json.dumps(report, indent=2))
    else:
        print("== Heltava build environment check ==")
        for c in report["checks"]:
            mark = "ok " if c["ok"] else ("FAIL" if c["level"] == "required" else "warn")
            print(f"  [{mark}] {c['name']}: {c['detail']}")
        print("READY to build" if report["ready"] else "NOT ready — fix the FAIL items above (see docs/BUILD_MACHINE.md)")
    return 0 if report["ready"] else 1

if __name__ == "__main__":
    raise SystemExit(main())
