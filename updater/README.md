# updater/ — Heltava updates. Channels: stable / beta / nightly. Semver.
- `updater.js` — client-side checker interface (no endpoint configured; unsigned manifests rejected).
- `release.mjs` — maintainer release tooling: Ed25519 keygen + signed update manifests + verify (tested).
  A client must verify signature AND artifact sha256 before installing. Production delivery uses
  signed MAR packages via Heltava's own update endpoint; never Mozilla's AUS.
