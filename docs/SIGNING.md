# Windows code signing — how every version gets signed

## DECISION (2026-12): Route A — SignPath Foundation (free)
Owner confirmed 2026-12-01 ("then use signpath"). Chosen over Azure Artifact
Signing: no cost, no personal identity/billing,
same Windows trust. Trade-offs accepted: publisher shows "SignPath
Foundation"; one manual approval click per release. Route B (Azure) remains
wired in CI as fallback (e.g. if SignPath declines for low visibility).
Application copy-paste kit: `docs/signpath-application.md`.

## Why (root cause, researched)
"Windows cannot access the specified device, path, or file" on launch is a
pre-launch refusal by a security layer. Windows 11 Smart App Control in
enforcement mode blocks unknown **unsigned** code by default with **no per-app
exception** (Microsoft Learn); Defender ASR rules on managed devices block
executables failing prevalence/trust criteria; and per-file "Allow"/"Unblock"
trust is tied to the file hash, so every new build starts over. Only a
trusted Authenticode signature carries trust from version to version.

## What CI does (`.github/workflows/windows-exe.yml`, job `build-msvc`)
Build (MSVC) → upload unsigned artifact → **sign** (route A or B below) →
copy signed binaries back → **hard gate**: `Get-AuthenticodeSignature` must be
`Valid` for `heltava.exe`, `heltava-test.exe`, and `heltava-core.exe` or the build fails → SHA-256 →
attach to the GitHub Release. Until a route is activated the build passes with
a loud `::warning:: ... shipping UNSIGNED` and nothing is signed — never faked.

## Route A — SignPath Foundation (free for open source) [default plan]
Free; trusted Sectigo certificate issued to **SignPath Foundation** (that name
shows as publisher); private key stays in SignPath's HSM; releases need a
quick manual approval click in SignPath per release. Eligibility: OSI licence
(MIT ✓, see LICENSE), public repo ✓, existing releases ✓, code-signing policy
in README ✓ (section "Code signing policy"), MFA on GitHub + SignPath.
Owner steps (~10 min + approval wait of days):
1. Enable 2FA on GitHub; apply at https://signpath.org/apply (repo URL,
   releases URL, description: "Heltava Browser native Windows preview built
   by GitHub Actions from this public repository").
2. In SignPath: install the SignPath GitHub App on this repo; create project
   (slug e.g. `heltava-browser`), signing policy `release-signing`, and a
   `default` artifact configuration mirroring
   `.signpath/artifact-configurations/default.xml` (sign all PE files).
3. Repo → Settings → Secrets and variables → Actions: secret
   `SIGNPATH_API_TOKEN`; variables `SIGNPATH_ORGANIZATION_ID`,
   `SIGNPATH_PROJECT_SLUG`, `SIGNPATH_SIGNING_POLICY_SLUG`.
4. Push the next tag; approve the signing request in SignPath; the release
   publishes signed exes and CI proves `Valid`.

## Route B — Azure Artifact Signing (~$9.99/mo, fully automatic)
Microsoft-managed OV certs in **your** validated name; no per-release clicks
(OIDC from GitHub Actions). Individuals must be in the US/Canada (orgs in
US/CA/EU/UK and more); needs a paid (pay-as-you-go) Azure subscription.
Owner steps:
1. Azure portal: create an Artifact Signing account + certificate profile;
   complete identity validation (Verified ID).
2. Register an Azure AD app for GitHub OIDC (federated credential for this
   repo); grant it the Artifact Signing role on the account.
3. Repo variables `AZURE_SIGNING_ACCOUNT`, `AZURE_SIGNING_PROFILE`; secrets
   `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`.
4. Push a tag — signing, gating, and publishing happen automatically.
(If both routes are ever configured, SignPath wins; the Azure steps skip.)

## Route C — Self-signed (wired 2026-12-01 at owner request; interim)
Free, immediate, no application. CI signs all three exes with the owner's
self-signed certificate when the `SELF_SIGN_PFX_BASE64` secret exists
(SignPath/Azure take precedence). It is **not Microsoft-trusted**: Smart App
Control may still block it; it provides a stable publisher identity and works
fully on PCs where the bundled `Heltava-SelfSign.cer` is installed. Full
setup, limits, and leak procedure: `docs/SELF_SIGNING.md`. Route A remains
the durable public fix and supersedes C automatically once activated.

## Alternatives noted in research (not wired)
Certum Open Source cert (~€49/yr, cloud key via SimplySign — CI login is
fiddly); traditional OV/EV certs ($200–500/yr, hardware/cloud HSM); Microsoft
Store distribution (Microsoft signs MSIX). A self-signed certificate is NOT
an option: SmartScreen/Smart App Control ignore it.

## Verify any downloaded build
PowerShell: `Get-AuthenticodeSignature .\heltava.exe` → `Status` must read
`Valid`, signer `SignPath Foundation` (route A) or the validated owner name
(route B). Or Explorer → Properties → Digital Signatures tab.
Note: even signed, SmartScreen reputation grows with download volume; SAC
accepts trusted-chain signatures immediately.
