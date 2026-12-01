# Heltava Gecko build (Windows x64) — see engine/README.md. Fails honestly without the toolchain.
param([switch]$DryRun, [string]$Source = "$PSScriptRoot\..\..\mozilla-esr128")
$ErrorActionPreference = "Stop"
Write-Host "== Heltava Gecko build (Windows x64) =="
Write-Host "Target source: $Source"
foreach ($t in @("python","git")) { if (-not (Get-Command $t -ErrorAction SilentlyContinue)) { throw "Missing prerequisite: $t" } }
if ($DryRun) {
  $tmp = Join-Path $env:TEMP "heltava-skeleton"; New-Item -ItemType Directory -Force "$tmp\browser\branding","$tmp\browser\app\profile" | Out-Null
  New-Item -ItemType File -Force "$tmp\mach" | Out-Null; "// skeleton" | Set-Content "$tmp\browser\app\profile\firefox.js"
  python "$PSScriptRoot\scripts\apply_overlay.py" --source $tmp --dry-run --allow-skeleton
  Write-Host "Dry run OK. No source fetched, nothing compiled. Real Windows builds also need Visual Studio 2022 + Windows SDK via mach bootstrap."
  exit 0
}
throw "Full Windows build: run engine/build.sh steps under Mozilla's Windows toolchain (mach bootstrap), or use this script's -DryRun. Not yet automated — see docs/GECKO_INTEGRATION_PLAN.md."
