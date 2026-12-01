// Heltava release tooling (Node, maintainer-side): Ed25519-signed update manifests.
// A manifest is { version, channel, url, sha256, minVersion } + signature (base64) over its
// canonical JSON. Clients must verify BOTH the signature and the artifact sha256 before
// installing anything (see updater.js). Usage:
//   node updater/release.mjs keygen signing-key.pem signing-pub.pem
//   node updater/release.mjs sign signing-key.pem manifest.json > signed-manifest.json
//   node updater/release.mjs verify signing-pub.pem signed-manifest.json
import { generateKeyPairSync, sign, verify, createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

export const canonical = manifest => JSON.stringify(Object.fromEntries(Object.entries(manifest).filter(([k]) => k !== "signature").sort(([a], [b]) => a < b ? -1 : 1)));
export function generateKeys() {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  return { publicPem: publicKey.export({ type: "spki", format: "pem" }), privatePem: privateKey.export({ type: "pkcs8", format: "pem" }) };
}
export const sha256Hex = bytes => createHash("sha256").update(bytes).digest("hex");
export function signManifest(manifest, privatePem) { return { ...manifest, signature: sign(null, Buffer.from(canonical(manifest)), privatePem).toString("base64") }; }
export function verifyManifest(signed, publicPem) {
  if (!signed?.signature || !signed.version || !signed.sha256) return false;
  try { return verify(null, Buffer.from(canonical(signed)), publicPem, Buffer.from(signed.signature, "base64")); } catch { return false; }
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const [cmd, a, b] = process.argv.slice(2);
  if (cmd === "keygen") { const k = generateKeys(); writeFileSync(a, k.privatePem); writeFileSync(b, k.publicPem); console.log("Keys written. Keep the private key offline."); }
  else if (cmd === "sign") console.log(JSON.stringify(signManifest(JSON.parse(readFileSync(b, "utf8")), readFileSync(a, "utf8")), null, 2));
  else if (cmd === "verify") console.log(verifyManifest(JSON.parse(readFileSync(b, "utf8")), readFileSync(a, "utf8")) ? "VALID signature" : "INVALID signature");
  else { console.error("usage: keygen|sign|verify ..."); process.exit(2); }
}
