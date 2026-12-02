# Self-signing (Route C) — free, local-trust only

Owner requested 2026-12-01 ("then lets just self sign"). This makes every
release carry a real Authenticode signature from Heltava's own self-signed
certificate. Read this before expecting miracles:

## What self-signing DOES
- Gives every release a **stable identity**: `CN=Heltava (Self-Signed)`.
  Version-to-version, the signer never changes, so trust decisions and
  allowlists keyed to the publisher can persist (unlike unsigned builds,
  where every file is a brand-new stranger).
- On a PC where `Heltava-SelfSign.cer` (bundled in the zip) is installed into
  Trusted Root + Trusted Publishers, `Get-AuthenticodeSignature` verifies
  Heltava releases as signed, and publisher-based prompts/policies can allow
  them.
- Costs $0, needs no application, no adult account holder, works today.

## What self-signing does NOT do
- It is **not** a Microsoft-trusted certificate. Smart App Control and
  SmartScreen use Microsoft's Trusted Root Program + cloud reputation; a
  self-signed certificate is on neither. **SAC may still block self-signed
  builds**, exactly as with unsigned ones. The durable public fix remains
  SignPath (docs/SIGNING.md, Route A) — self-signing is the interim/free
  identity, and CI prefers SignPath automatically once activated.
- Never describe a self-signed release as "signed" without the words
  "self-signed". CI prints a loud warning saying the same.

## Setup (one time, owner + parent/guardian, ~10 minutes)
1. On a Windows PC: download `packaging/windows/New-HeltavaSelfSignCert.ps1`
   from this repo and run:
   `powershell -ExecutionPolicy Bypass -File .\New-HeltavaSelfSignCert.ps1`
2. In GitHub repo Settings -> Secrets and variables -> Actions, create:
   - secret `SELF_SIGN_PFX_BASE64` = contents of the generated
     `Heltava-SelfSign-PFX-Base64.txt`
   - secret `SELF_SIGN_PFX_PASSWORD` = the password chosen in step 1
3. Delete the generated `.pfx` and `-Base64.txt` files (keep an offline
   private backup or the identity is lost). **Never** commit them (`.gitignore`
   blocks them), never paste them in chat/issues.
4. Push the next tag. CI signs all three exes (Route C step), exports the
   public cert into the zip as `Heltava-SelfSign.cer` next to
   `Install-HeltavaCertificate.ps1`, and fails if the Heltava signature is
   missing. Hashes/checksums are computed after signing.

## For users (per PC, admin + parent/guardian)
Extract `heltava-win64.zip`, right-click `Install-HeltavaCertificate.ps1` ->
Run with PowerShell as Administrator, verify the thumbprint prompt came from
the official release, type YES. This trusts Heltava's self-signing key on
that PC — only do it for official releases.

## If the key leaks
Delete both secrets, re-run the setup script (new certificate), replace the
secrets. Builds signed with the leaked key must be considered untrusted;
publish a notice and a fresh release.
