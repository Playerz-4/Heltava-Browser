# Heltava build-machine bootstrap (Windows x64). See docs/BUILD_MACHINE.md first:
# Visual Studio 2022 (Desktop development with C++), Windows 11 SDK, git, Python.
# mach bootstrap installs MozillaBuild/Rust/Clang as needed.
param([switch]$CheckOnly, [switch]$FetchOnly, [string]$Source = "$PSScriptRoot\..\..\..\mozilla-esr128", [string]$SignKey = "")
$ErrorActionPreference = "Stop"
$Root = (Resolve-Path "$PSScriptRoot\..\..").Path
Write-Host "== Heltava bootstrap (Windows x64) =="
python "$Root\engine\bootstrap\check_env.py"
if ($LASTEXITCODE -ne 0) { if ($CheckOnly) { exit 1 }; throw "Machine not ready — fix FAIL items in docs/BUILD_MACHINE.md. Nothing was fetched or built." }
if ($CheckOnly) { Write-Host "Environment OK."; exit 0 }
if (-not (Test-Path "$Source\mach")) {
  Write-Host "Fetching pinned ESR source (full clone — tens of GB)..."
  git clone --branch esr128 https://github.com/mozilla/gecko-dev $Source
  if (git config --global --get core.longpaths) {} else { git config --global core.longpaths true; Write-Host "Enabled git core.longpaths (required on Windows)." }
}
git -C $Source rev-parse HEAD | Set-Content "$Root\engine\gecko\REVISION.lock"
python "$Root\engine\scripts\apply_overlay.py" --source $Source --with-patches
Copy-Item "$Root\engine\gecko\mozconfig.windows-x64" "$Source\.mozconfig" -Force
Copy-Item "$Root\engine\gecko\mozconfig.common" "$Source\heltava-mozconfig.common" -Force
if ($FetchOnly) { Write-Host "Fetch + overlay done."; exit 0 }
Push-Location $Source
.\mach bootstrap --application-choice=browser --no-interactive
.\mach build
.\mach package
Pop-Location
$Dist = "$Root\heltava-dist"; New-Item -ItemType Directory -Force $Dist | Out-Null
Copy-Item "$Source\obj-heltava-win64\dist\*" $Dist -Recurse -Force
$keyArg = if ($SignKey) { "--key $SignKey" } else { "" }
Invoke-Expression "node `"$Root\packaging\release.mjs`" manifest --dir `"$Dist`" --version 0.10.0-alpha --channel nightly --out `"$Dist\release-manifest.json`" $keyArg"
Write-Host "Build complete. Artifacts + release manifest in $Dist"
