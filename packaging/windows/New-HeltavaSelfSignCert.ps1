# Creates Heltava's self-signed code-signing certificate (ONE TIME setup).
# Run with a parent/guardian. The PRIVATE key never goes in the repo, in chat,
# or in an issue — it becomes two GitHub repo secrets and this PC's files.
#Requires -Version 5.1
[CmdletBinding()]
param([int]$Years = 3)
$ErrorActionPreference = "Stop"

Write-Host ""
Write-Host "Heltava self-signed certificate setup" -ForegroundColor Cyan
Write-Host "This creates a code-signing identity for Heltava releases."
Write-Host "It is NOT a Microsoft-trusted certificate: Windows Smart App Control may"
Write-Host "still block downloads on other PCs. On PCs where the public certificate"
Write-Host "is installed as trusted, signed Heltava builds carry a stable identity."
Write-Host ""

$cert = New-SelfSignedCertificate -Type CodeSigningCert `
  -Subject "CN=Heltava (Self-Signed)" `
  -FriendlyName "Heltava Self-Signed Code Signing" `
  -CertStoreLocation "Cert:\CurrentUser\My" `
  -NotAfter (Get-Date).AddYears($Years) `
  -HashAlgorithm SHA256 -KeyAlgorithm RSA -KeyLength 3072

Write-Host "Certificate created. Thumbprint: $($cert.Thumbprint)"
$pwd = Read-Host "Create a password for the private-key (.pfx) file" -AsSecureString

$pfxPath = Join-Path $PWD "Heltava-SelfSign.pfx"
$cerPath = Join-Path $PWD "Heltava-SelfSign-Public.cer"
$b64Path = Join-Path $PWD "Heltava-SelfSign-PFX-Base64.txt"
Export-PfxCertificate -Cert $cert -FilePath $pfxPath -Password $pwd | Out-Null
Export-Certificate -Cert $cert -FilePath $cerPath | Out-Null
[Convert]::ToBase64String([IO.File]::ReadAllBytes($pfxPath)) | Out-File -Encoding ascii $b64Path

Write-Host ""
Write-Host "Files created in this folder:" -ForegroundColor Cyan
Write-Host "  Heltava-SelfSign.pfx            <- PRIVATE KEY. Never share/commit/upload anywhere except the secret below."
Write-Host "  Heltava-SelfSign-PFX-Base64.txt <- same private key as text. Same rule."
Write-Host "  Heltava-SelfSign-Public.cer     <- public certificate (safe to share; CI also bundles it in releases)."
Write-Host ""
Write-Host "Next steps (GitHub repo -> Settings -> Secrets and variables -> Actions):" -ForegroundColor Cyan
Write-Host "  1. New repository secret SELF_SIGN_PFX_BASE64   = contents of Heltava-SelfSign-PFX-Base64.txt"
Write-Host "  2. New repository secret SELF_SIGN_PFX_PASSWORD = the password you just created"
Write-Host "  3. DELETE Heltava-SelfSign.pfx and Heltava-SelfSign-PFX-Base64.txt from this PC"
Write-Host "     (keep a backup ONLY somewhere private and offline, or future releases cannot be signed with this identity)."
Write-Host "  4. Tell the developer 'self-sign secrets are set' — the next release is self-signed automatically."
Write-Host ""
Write-Host "If the private key or password ever leaks: delete both secrets, run this script again, replace them." -ForegroundColor Yellow
