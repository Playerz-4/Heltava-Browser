// Canonical manifest serialisation shared by the Node release tooling
// (updater/release.mjs) and the browser client verifier (updater/updater.js):
// top-level keys sorted, `signature` excluded. Change only with a version bump.
export const canonicalManifest = manifest =>
  JSON.stringify(Object.fromEntries(Object.entries(manifest).filter(([k]) => k !== "signature").sort(([a], [b]) => (a < b ? -1 : 1))));
