# Preparing a Heltava build machine
One command does everything once the machine is suitable:
```bash
./engine/bootstrap/bootstrap.sh --check-only     # diagnose first
./engine/bootstrap/bootstrap.sh                  # fetch -> overlay -> bootstrap -> build -> package -> signed manifest
# Windows: .\engine\bootstrap\bootstrap.ps1  (same switches)
```
## Minimums (enforced/warned by check_env.py)
| | Required | Recommended |
|---|---|---|
| Free disk | 60 GB | 100 GB+ (SSD) |
| RAM | 8 GB | 16–32 GB |
| CPU | — | 4+ cores |
| Tools | git, Python 3 | Rust/Clang (installed by `mach bootstrap` if missing) |

## Windows specifics
Visual Studio 2022 with "Desktop development with C++", Windows 11 SDK, git for Windows
(bootstrap enables `core.longpaths`), Python 3. `mach bootstrap` installs MozillaBuild,
Rust and Clang. Expect the first build to take 1–4+ hours depending on hardware.
## Linux specifics
A compiler toolchain + libraries per Mozilla's Linux build docs (`mach bootstrap` detects
your distro and lists/install packages). macOS: Xcode Command Line Tools; Apple Silicon
builds need the macOS mozconfig adjusted at first-build time.
## Self-hosted CI runner
Label a suitable machine `heltava-gecko`; `.github/workflows/gecko.yml` (manual dispatch)
runs the same bootstrap there and uploads `heltava-dist/` as an artifact.
## Troubleshooting honestly
If `check_env.py` fails, do not force it: Gecko builds on undersized machines OOM during
linking or run for many hours. The checker names exactly what to fix.
