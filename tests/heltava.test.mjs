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

test(".helx package parser reads the bundled sample package", async () => {
  const { readFileSync } = await import("node:fs");
  const { parseHelx } = await import("../extensions/helx-package.js");
  const buf = readFileSync("extensions/samples/sample.helx");
  const { extension, fileList } = await parseHelx(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  assert.equal(extension.name, "Sample Notes"); assert.ok(fileList.includes("manifest.json"));
  await assert.rejects(() => parseHelx(new ArrayBuffer(10)), /Not a ZIP/);
});

test(".helx customization validator allows theme/UI packs and rejects unsafe ones", async () => {
  const { SAMPLE_THEME_MANIFEST } = await import("../extensions/manifest.js");
  assert.equal(validateHelxManifest(SAMPLE_THEME_MANIFEST).valid, true);
  const bad = (patch) => validateHelxManifest({ ...SAMPLE_THEME_MANIFEST, customization: patch }).valid;
  assert.equal(bad({ theme: { accent: "red" } }), false);                    // non-hex colour
  assert.equal(bad({ theme: { accent: "#fff", evil: 1 } }), false);          // unknown theme key
  assert.equal(bad({ theme: { radius: 99 } }), false);                       // radius out of range
  assert.equal(bad({ css: "../evil.css" }), false);                          // path traversal
  assert.equal(bad({ ui: { toolbarButtons: [{ id: "x", label: "X", icon: "X", url: "javascript:alert(1)" }] } }), false); // unsafe URL
  assert.equal(bad({ ui: { homeShortcuts: [{ title: "Ok", url: "https://example.com/" }] } }), true);
  // customization needs no permissions at all
  assert.equal(validateHelxManifest({ ...SAMPLE_THEME_MANIFEST, permissions: [] }).valid, true);
});

test(".helx CSS sanitizer strips remote loads, script tricks and style breakouts", async () => {
  const { sanitizeHelxCss } = await import("../extensions/customization.js");
  const dirty = `@import "https://evil.example/x.css"; a{background:url(https://evil.example/beacon.png)} b{width:expression(alert(1))} </style><script>alert(1)</script> #tabbar{border-color:#fff}`;
  const clean = sanitizeHelxCss(dirty);
  assert.ok(!/@import|url\s*\(|expression|javascript:|<\/style|<script/i.test(clean));
  assert.match(clean, /#tabbar\{border-color:#fff\}/); // legitimate shell styling survives
});

test(".helx parser extracts customization + sanitized CSS from the Midnight Neon pack", async () => {
  const { readFileSync } = await import("node:fs");
  const { parseHelx } = await import("../extensions/helx-package.js");
  const buf = readFileSync("extensions/samples/midnight-neon.helx");
  const { extension, customization, css } = await parseHelx(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  assert.equal(extension.name, "Midnight Neon");
  assert.deepEqual(extension.permissions, []);
  assert.equal(customization.theme.accent, "#ff2ea6");
  assert.equal(customization.ui.toolbarButtons.length, 2);
  assert.equal(customization.ui.homeShortcuts.length, 2);
  assert.equal(customization.ui.hero.title, "Heltava Neon");
  assert.match(css, /#tabbar/); assert.equal(extension.customCss, css);
});
test("update manifest Ed25519 signing roundtrip and tamper detection", async () => {
  const { generateKeys, signManifest, verifyManifest, sha256Hex } = await import("../updater/release.mjs");
  const keys = generateKeys();
  const manifest = { version: "0.5.0", channel: "beta", url: "https://updates.heltava.example/heltava.mar", sha256: sha256Hex("artifact-bytes") };
  const signed = signManifest(manifest, keys.privatePem);
  assert.equal(verifyManifest(signed, keys.publicPem), true);
  assert.equal(verifyManifest({ ...signed, version: "9.9.9" }, keys.publicPem), false);
  assert.equal(verifyManifest(signed, generateKeys().publicPem), false);
});
test("account dev server: register/login/me/logout with hashed storage", async () => {
  const { createAccountServer } = await import("../accounts/server/server.mjs");
  const { mkdtempSync, readFileSync } = await import("node:fs"); const { tmpdir } = await import("node:os"); const { join } = await import("node:path");
  const dataFile = join(mkdtempSync(join(tmpdir(), "heltava-acct-")), "accounts.json");
  const server = createAccountServer({ dataFile });
  await new Promise(r => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (p, b, token) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) }, body: JSON.stringify(b) });
  try {
    assert.equal((await post("/v1/register", { email: "a@b.co", username: "alice_1", password: "correct horse" })).status, 201);
    assert.equal((await post("/v1/register", { email: "a@b.co", username: "alice_1", password: "correct horse" })).status, 409);
    assert.equal((await post("/v1/login", { identifier: "alice_1", password: "wrong password" })).status, 401);
    const login = await (await post("/v1/login", { identifier: "alice_1", password: "correct horse" })).json();
    assert.ok(login.token);
    const me = await (await fetch(base + "/v1/me", { headers: { authorization: "Bearer " + login.token } })).json();
    assert.equal(me.username, "alice_1");
    await post("/v1/logout", {}, login.token);
    assert.equal((await fetch(base + "/v1/me", { headers: { authorization: "Bearer " + login.token } })).status, 401);
    assert.ok(!readFileSync(dataFile, "utf8").includes("correct horse"), "password must never be stored in plaintext");
  } finally { server.close(); }
});

test("tab groups: assign, list, ungroup (pure tab model)", async () => {
  const { TabManager } = await import("../interface/js/tabs.js");
  const tm = new TabManager();
  const a = tm.add("https://a.example"), b = tm.add("https://b.example");
  tm.setGroup(a.id, { name: "Research", color: "#2ea043" });
  tm.setGroup(b.id, { name: "Research", color: "#2ea043" });
  assert.deepEqual(tm.groups().map(g => g.name), ["Research"]);
  tm.setGroup(a.id, null);
  assert.equal(tm.tabs.find(x => x.id === a.id).group, null); assert.equal(tm.tabs.find(x => x.id === b.id).group.name, "Research");
});
