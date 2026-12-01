import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, mergeSettings } from "../core/config.js";
import { searchDemoIndex, looksLikeUrl, normalizeUrl, PROVIDERS } from "../search/providers.js";
import { validateHelxManifest, SAMPLE_MANIFEST } from "../extensions/manifest.js";
import { compareVersions } from "../updater/updater.js";

test("default settings are sharp/dark with setup incomplete", () => {
  assert.equal(DEFAULT_SETTINGS.theme, "dark"); assert.equal(DEFAULT_SETTINGS.setupComplete, false);
  assert.equal(DEFAULT_SETTINGS.searchProvider, "heltava");
});
test("mergeSettings deep-merges toolbar and ignores unknown keys", () => {
  const s = mergeSettings({ theme: "light", toolbar: { home: false }, bogus: 1 });
  assert.equal(s.theme, "light"); assert.equal(s.toolbar.home, false); assert.equal(s.toolbar.downloads, true); assert.equal(s.bogus, undefined);
});
test("Heltava Engine is a provider with no AI backend connected", () => {
  assert.equal(PROVIDERS.heltava.backendConnected, false);
  assert.match(PROVIDERS.heltava.buildSearchUrl("gecko"), /heltava:\/\/search/);
});
test("demo index search ranks matches and returns none for gibberish", () => {
  assert.ok(searchDemoIndex("gecko").length >= 1); assert.equal(searchDemoIndex("zzzzqqq").length, 0);
});
test("URL detection and normalization", () => {
  assert.ok(looksLikeUrl("example.com")); assert.ok(looksLikeUrl("https://a.org/x")); assert.ok(!looksLikeUrl("how do browsers work"));
  assert.equal(normalizeUrl("example.com"), "https://example.com"); assert.equal(normalizeUrl("localhost:8000"), "http://localhost:8000");
});
test(".helx manifest validator enforces version, semver and permission allowlist", () => {
  assert.equal(validateHelxManifest(SAMPLE_MANIFEST).valid, true);
  assert.equal(validateHelxManifest({ ...SAMPLE_MANIFEST, permissions: ["cookies-steal"] }).valid, false);
  assert.equal(validateHelxManifest({ ...SAMPLE_MANIFEST, version: "1.0" }).valid, false);
});
test("semver comparison for updater channels", () => {
  assert.equal(compareVersions("0.2.0", "0.1.0"), 1); assert.equal(compareVersions("1.0.0", "1.0.0"), 0); assert.equal(compareVersions("0.1.0", "0.2.0"), -1);
});

test("manifestToExtension builds a disabled registry record only from valid manifests", async () => {
  const { manifestToExtension, SAMPLE_MANIFEST } = await import("../extensions/manifest.js");
  const ext = manifestToExtension(SAMPLE_MANIFEST);
  assert.equal(ext.enabled, false); assert.ok(ext.id.endsWith("@heltava.example")); assert.deepEqual(ext.permissions, ["activeTab"]);
  assert.throws(() => manifestToExtension({ name: "x" }), /Invalid .helx manifest/);
});
