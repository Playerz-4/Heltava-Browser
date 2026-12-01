// Heltava release packaging (Node, maintainer-side): builds a signed release manifest
// for a directory of artifacts and verifies one (signature + per-file sha256/size).
// Usage:
//   node packaging/release.mjs manifest --dir dist --version 0.8.0 --channel beta --base-url https://updates.heltava.example/ --key signing-key.pem --out manifest.signed.json
//   node packaging/release.mjs verify --manifest manifest.signed.json --pub signing-pub.pem --dir dist
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { signManifest, verifyManifest } from "../updater/release.mjs";

export function buildReleaseManifest({ dir, version, channel = "nightly", baseUrl = "" }) {
  const artifacts = readdirSync(dir).filter(f => statSync(join(dir, f)).isFile()).sort().map(file => {
    const bytes = readFileSync(join(dir, file));
    return { file, size: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"), url: baseUrl ? baseUrl.replace(/\/?$/, "/") + file : file };
  });
  return { product: "heltava", version, channel, createdAt: new Date().toISOString(), artifacts };
}
export function verifyReleaseManifest(signed, publicPem, dir) {
  const errors = [];
  if (!verifyManifest(signed, publicPem)) errors.push("manifest signature invalid");
  for (const a of signed.artifacts || []) {
    try {
      const bytes = readFileSync(join(dir, a.file));
      if (bytes.length !== a.size) errors.push(`${a.file}: size mismatch`);
      if (createHash("sha256").update(bytes).digest("hex") !== a.sha256) errors.push(`${a.file}: sha256 mismatch`);
    } catch { errors.push(`${a.file}: missing`); }
  }
  return { ok: errors.length === 0, errors };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2); const opt = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
  if (args[0] === "manifest") {
    const manifest = buildReleaseManifest({ dir: opt("--dir"), version: opt("--version"), channel: opt("--channel") || "nightly", baseUrl: opt("--base-url") || "" });
    const signed = opt("--key") ? signManifest(manifest, readFileSync(opt("--key"), "utf8")) : manifest;
    writeFileSync(opt("--out"), JSON.stringify(signed, null, 2));
    console.log(`Manifest for ${manifest.artifacts.length} artifact(s) written to ${opt("--out")}${opt("--key") ? " (signed)" : " (UNSIGNED — pass --key to sign)"}`);
  } else if (args[0] === "verify") {
    const r = verifyReleaseManifest(JSON.parse(readFileSync(opt("--manifest"), "utf8")), readFileSync(opt("--pub"), "utf8"), opt("--dir"));
    console.log(r.ok ? "Release manifest VALID (signature + hashes)" : "INVALID: " + r.errors.join("; "));
    process.exit(r.ok ? 0 : 1);
  } else { console.error("usage: manifest|verify ..."); process.exit(2); }
}
