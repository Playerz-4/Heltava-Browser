# Self-signing — automatic, no secrets

Owner requested 2026-12-02 ("add self signing with no secret codes"). Every
Windows release build now signs itself in CI:

1. The GitHub Windows runner mints a fresh self-signed certificate
   (`CN=Heltava (Self-Signed)`, RSA-3072, code-signing EKU, 3-year dates)
   using .NET — the private key exists only in the runner's temp folder and
   is deleted when the build ends. **No secrets, no stored keys, nothing for
   the owner to set up.**
2. `signtool` signs `heltava.exe` (SHA-256, timestamped, with an
   untimestamped retry). GitHub does the signing; users never sign or
   install anything.
3. CI verifies the file carries the Heltava self-signed signature (build
   fails if missing). Hashes/checksums are computed after signing. The
   release zip contains only `heltava.exe` + `TROUBLESHOOT.txt`
   (certificate/trust helper files were removed at owner direction).

## The honest limits
- **Not Microsoft-trusted.** Smart App Control/SmartScreen trust only
  certificates chained to Microsoft's Trusted Root Program. A self-signed
  signature is real but unknown to Microsoft: **SAC may still block these
  builds.** Never describe a self-signed release as just "signed" — say
  "self-signed".
- **New certificate every release** (that's the price of "no secrets":
  there is deliberately no stored key). The thumbprint changes per version.
  The durable fixes remain a trusted certificate (Azure, wired and dormant)
  or Microsoft Store distribution (Microsoft signs MSIX), where identity
  persists across releases.
- Because the key is ephemeral and never leaves the runner, nobody — owner
  included — can sign anything else as "Heltava" between releases. If that
  ever needs to change (persistent identity), the key must be stored as a
  GitHub secret, which the owner explicitly declined.
