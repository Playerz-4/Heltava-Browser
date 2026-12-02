# Installs Heltava's SELF-SIGNED public certificate on THIS PC so Windows can
# verify self-signed Heltava releases. Run as Administrator, with a
# parent/guardian, and ONLY with a Heltava-SelfSign.cer that came inside an
# official heltava-win64.zip from the project's GitHub Releases page.
# This trusts anything signed with Heltava's self-signing key on this PC.
#Requires -Version 5.1
$ErrorActionPreference = "Stop"

$isAdmin = ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) { Write-Host "Please right-click this file -> Run with PowerShell AS ADMINISTRATOR (with a parent/guardian)." -ForegroundColor Yellow; exit 1 }

$cer = Join-Path $PSScriptRoot "Heltava-SelfSign.cer"
if (!(Test-Path $cer)) { Write-Host "Heltava-SelfSign.cer not found next to this script. Extract the full heltava-win64.zip first." -ForegroundColor Red; exit 1 }

$cert = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($cer)
Write-Host "Certificate: $($cert.Subject)"
Write-Host "Thumbprint:  $($cert.Thumbprint)"
Write-Host "Only continue if you downloaded this inside heltava-win64.zip from the official Heltava GitHub Releases."
$ans = Read-Host "Type YES to trust this certificate on this PC"
if ($ans -ne "YES") { Write-Host "Cancelled."; exit 0 }

Import-Certificate -FilePath $cer -CertStoreLocation Cert:\LocalMachine\Root | Out-Null
Import-Certificate -FilePath $cer -CertStoreLocation Cert:\LocalMachine\TrustedPublisher | Out-Null
Write-Host "Installed. Self-signed Heltava releases now verify as signed by 'Heltava (Self-Signed)' on this PC." -ForegroundColor Green
Write-Host "Note: Smart App Control uses Microsoft's own trusted list and may still block unsigned-reputation apps."
