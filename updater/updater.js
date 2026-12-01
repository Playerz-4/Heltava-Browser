// Updater design (0.1: interface only). Production: fetch signed manifest from update endpoint,
// verify signature (minisign/Ed25519) before applying. No endpoint is configured yet — do not fake checks.
export function compareVersions(a, b) {
  const pa = a.replace(/-.*$/, "").split(".").map(Number), pb = b.replace(/-.*$/, "").split(".").map(Number);
  for (let i = 0; i < 3; i++) { if ((pa[i]||0) !== (pb[i]||0)) return (pa[i]||0) < (pb[i]||0) ? -1 : 1; }
  return 0;
}
import { canonicalManifest } from "./canonical.mjs";
// Verify a signed update manifest with WebCrypto (Ed25519). publicKey may be a
// CryptoKey or a base64 SPKI DER string. Returns false on ANY anomaly — callers
// must treat false as "do not install".
export async function verifySignedManifest(signed, publicKey) {
  try {
    if (!signed?.signature || !signed.version) return false;
    const key = publicKey instanceof CryptoKey ? publicKey
      : await crypto.subtle.importKey("spki", Uint8Array.from(atob(publicKey), c => c.charCodeAt(0)), { name: "Ed25519" }, false, ["verify"]);
    const sig = Uint8Array.from(atob(signed.signature), c => c.charCodeAt(0));
    return await crypto.subtle.verify({ name: "Ed25519" }, key, sig, new TextEncoder().encode(canonicalManifest(signed)));
  } catch { return false; }
}
export class Updater {
  constructor(currentVersion, channel = "nightly", endpoint = null) { this.currentVersion = currentVersion; this.channel = channel; this.endpoint = endpoint; }
  async checkForUpdates() {
    if (!this.endpoint) return { status: "no-endpoint", message: "No update endpoint configured in 0.1 Alpha. Updates are not being checked." };
    const res = await fetch(`${this.endpoint}/${this.channel}.json`);
    if (!res.ok) throw new Error("Update check failed: " + res.status);
    const manifest = await res.json();
    if (!manifest.version || !manifest.signature) throw new Error("Unsigned update manifest rejected.");
    return { status: compareVersions(manifest.version, this.currentVersion) > 0 ? "available" : "current", manifest };
  }
}
