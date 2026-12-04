import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPublicKey } from "node:crypto";
import { buildReleaseManifest, verifyReleaseManifest } from "../packaging/release.mjs";
import { generateKeys, signManifest } from "../updater/release.mjs";
import { verifySignedManifest } from "../updater/updater.js";

const read = p => readFileSync(p, "utf8");
test("release manifest: build, sign, verify; tampering detected", () => {
  const dir = mkdtempSync(join(tmpdir(), "heltava-rel-"));
  writeFileSync(join(dir, "heltava.zip"), "fake-artifact-bytes");
  writeFileSync(join(dir, "notes.txt"), "release notes");
  const keys = generateKeys();
  const manifest = buildReleaseManifest({ dir, version: "0.8.0", channel: "beta", baseUrl: "https://updates.heltava.example" });
  assert.equal(manifest.artifacts.length, 2);
  assert.match(manifest.artifacts[0].url, /^https:\/\/updates\.heltava\.example\//);
  const signed = signManifest(manifest, keys.privatePem);
  assert.deepEqual(verifyReleaseManifest(signed, keys.publicPem, dir), { ok: true, errors: [] });
  writeFileSync(join(dir, "heltava.zip"), "tampered");
  const bad = verifyReleaseManifest(signed, keys.publicPem, dir);
  assert.equal(bad.ok, false); assert.ok(bad.errors.some(e => e.includes("sha256")));
});
test("browser-side WebCrypto verifier accepts the Node signer's manifests", async () => {
  const keys = generateKeys();
  const signed = signManifest({ product: "heltava", version: "0.8.0", channel: "beta", artifacts: [] }, keys.privatePem);
  const spkiB64 = createPublicKey(keys.publicPem).export({ type: "spki", format: "der" }).toString("base64");
  assert.equal(await verifySignedManifest(signed, spkiB64), true);
  assert.equal(await verifySignedManifest({ ...signed, version: "6.6.6" }, spkiB64), false);
});
test("Windows installer skeletons are Heltava-only and fail without a build", () => {
  const nsi = read("packaging/windows/heltava.nsi");
  for (const n of ["DIST_DIR must point", "heltava.exe", "WriteUninstaller", 'Software\\Heltava', "MUI_PAGE_LICENSE"]) assert.ok(nsi.includes(n), n);
  const branding = read("engine/gecko/overlay/browser/branding/heltava/branding.nsi");
  assert.ok(branding.includes('BrandFullName         "Heltava Browser"'));
  assert.ok(!branding.includes('"Firefox') && !branding.includes("download.mozilla.org") && !branding.includes("support.mozilla.org"), "Heltava values only (MPL header comment excepted)");
  assert.ok(branding.includes('CertNameDownload   ""'), "no fake signing identity");
});

test("release.mjs CLI builds an UNSIGNED manifest without a key (no bogus key read)", () => {
  const dir = mkdtempSync(join(tmpdir(), "heltava-cli-"));
  writeFileSync(join(dir, "a.txt"), "artifact");
  const out = join(dir, "manifest.json");
  execFileSync("node", ["packaging/release.mjs", "manifest", "--dir", dir, "--version", "1.0.0", "--out", out], { encoding: "utf8" });
  const manifest = JSON.parse(readFileSync(out, "utf8"));
  assert.equal(manifest.version, "1.0.0"); assert.equal(manifest.signature, undefined);
});
