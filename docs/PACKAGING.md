# Packaging & Releases
## Today (no Gecko binary yet)
- `packaging/release.mjs` builds a **release manifest** (per-artifact sha256 + size) and signs it
  with the maintainer Ed25519 key (`updater/release.mjs keygen`). Clients verify signature AND
  hashes before trusting any artifact (`verifySignedManifest` in `updater/updater.js`, shared
  canonical form in `updater/canonical.mjs`). Unsigned manifests are build warnings in CI and
  must be rejected by clients.
- `.github/workflows/release.yml` (tag push): packages the prototype, builds the manifest
  (signed only if the `HELTAVA_SIGNING_KEY` secret exists), uploads both as release assets.
## Windows installer (after first Gecko build)
- In-tree: `browser/branding/heltava/branding.nsi` (Heltava defines mirroring ESR128's nightly
  file; certificate defines intentionally empty — dev builds are unsigned and labelled as such).
- Standalone: `packaging/windows/heltava.nsi` packages a `mach package` output directory
  (`makensis /DDIST_DIR=... /DVERSION=...`). It refuses to build without `DIST_DIR`.
- Code signing requires a real Heltava certificate; never invent a CertName.
## Updates delivery (Phase 6)
Firefox-style MAR updates need Mozilla's `mar`/`mbsdiff` tools produced by the Gecko build;
the plan is: build MAR in CI → hash + sign the release manifest → serve from Heltava's own
update endpoint → client verifies manifest signature, MAR hash, then applies. No Mozilla AUS.
## Linux / macOS (later)
Linux: tarball + AppImage once the Linux build exists. macOS: signed + notarized DMG
requires an Apple Developer account — planned, not claimed.
