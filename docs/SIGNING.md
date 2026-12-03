# Windows code signing — status and options

## STATUS (2026-12-02): automatic self-signing ON; no trusted route
Owner decisions: SignPath Foundation route **scrapped entirely** (2026-12-02,
pipeline steps, config, and application kit removed); the MSI installer
route was removed earlier; self-signing was first built with owner-held
secrets, scrapped, then re-added **with no secrets** (2026-12-02): CI mints
an ephemeral self-signed certificate per build and signs every exe
(`docs/SELF_SIGNING.md`). **Current releases are SELF-SIGNED — a real
signature, but not Microsoft-trusted** (Smart App Control may still block).
Never call a release "signed" without the word "self-signed" unless the
gate below verifies `Valid` from a trusted route.

## Why signing matters (root cause, researched)
"Windows cannot access the specified device, path, or file" on launch is a
pre-launch refusal by a security layer. Windows 11 Smart App Control in
enforcement mode blocks unknown **unsigned** code by default with **no per-app
exception** (Microsoft Learn); Defender ASR rules on managed devices block
executables failing prevalence/trust criteria; and per-file "Allow"/"Unblock"
trust is tied to the file hash, so every new build starts over. Only a
trusted Authenticode signature carries trust from version to version.
Self-signed certificates do not count (not in Microsoft's Trusted Root
Program) — this was evaluated and rejected as a fix.

## What CI does (`.github/workflows/windows-exe.yml`, job `build-msvc`)
Build (MSVC) → hash/zip **after** any signing → smoke-test (binaries are
launched on the Windows runner) → Defender scan → attach to the GitHub
Release. The signature gate is dormant until a route is configured: once
`AZURE_SIGNING_ACCOUNT` is set, `Get-AuthenticodeSignature` must report
`Valid` for `heltava.exe`, `heltava-test.exe`, and `heltava-core.exe` or the
build fails — no configured release can ship unsigned.

## Remaining option — Azure Artifact Signing (~$9.99/mo, fully automatic)
Microsoft-managed OV certs in the owner's validated name; no per-release
clicks (OIDC from GitHub Actions). Individuals must be in the US/Canada;
needs a paid (pay-as-you-go) Azure subscription and identity validation,
which requires an adult account holder.
Owner steps:
1. Azure portal: create an Artifact Signing account + certificate profile;
   complete identity validation (Verified ID).
2. Register an Azure AD app for GitHub OIDC (federated credential for this
   repo); grant it the Artifact Signing role on the account.
3. Repo variables `AZURE_SIGNING_ACCOUNT`, `AZURE_SIGNING_PROFILE`; secrets
   `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`.
4. Push a tag — signing, gating, and publishing happen automatically.

## Alternatives noted in research (not wired)
Certum Open Source cert (~€49/yr, cloud key via SimplySign — CI login is
fiddly); traditional OV/EV certs ($200–500/yr, hardware/cloud HSM); Microsoft
Store distribution (Microsoft signs MSIX); SignPath Foundation (free for
OSS, removed at owner direction 2026-12-02).

## Verify any downloaded build
PowerShell: `Get-AuthenticodeSignature .\heltava.exe` → `Status` must read
`Valid` with a trusted signer before a build may be called signed. Today it
will read `NotSigned` — that is the honest, expected state.
Note: even once signed, SmartScreen reputation grows with download volume;
Smart App Control accepts trusted-chain signatures immediately.
