import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const read = p => readFileSync(p, "utf8");
test("gecko pin is an ESR branch with honest unfetched revision", () => {
  const pin = JSON.parse(read("engine/gecko/PINNED_VERSION.json"));
  assert.match(pin.esrBranch, /esr/); assert.ok(pin.sourceHg.includes("hg.mozilla.org"));
  assert.match(read("engine/gecko/REVISION.lock"), /^[0-9a-f]{40}/m); assert.equal(pin.validatedRevision.length, 40);
});
test("mozconfigs use Heltava branding and disable Mozilla updater/telemetry", () => {
  const common = read("engine/gecko/mozconfig.common");
  assert.match(common, /--with-branding=browser\/branding\/heltava/);
  assert.match(common, /--disable-updater/); assert.match(common, /--disable-telemetry/);
  for (const p of ["windows-x64", "linux-x64", "macos"]) assert.ok(existsSync(`engine/gecko/mozconfig.${p}`), p);
});
test("branding overlay has identity, icons and no Firefox app id", () => {
  const conf = read("engine/gecko/overlay/browser/branding/heltava/configure.sh");
  assert.match(conf, /MOZ_APP_DISPLAYNAME="Heltava"/); assert.match(conf, /MOZ_MACBUNDLE_ID=heltava/); assert.ok(!conf.includes("{ec8030f7-c20a-464f-9b0e-13a3a9e97384}"), "must not reuse Firefox GUID");
  for (const s of [16, 22, 24, 32, 48, 64, 128, 256]) assert.ok(readFileSync(`engine/gecko/overlay/browser/branding/heltava/default${s}.png`).subarray(1, 4).toString() === "PNG");
  assert.match(read("engine/gecko/overlay/browser/branding/heltava/locales/en-US/brand.ftl"), /-brand-short-name = Heltava/);
});
test("default prefs: Heltava home, no telemetry/AI/pocket, HTTPS + tracking protection", () => {
  const prefs = read("engine/gecko/overlay/browser/app/profile/heltava.js");
  for (const needle of ['about:heltava-home', '"toolkit.telemetry.enabled", false', '"browser.ml.chat.enabled", false', '"extensions.pocket.enabled", false', '"dom.security.https_only_mode", true', 'Heltava Engine'])
    assert.ok(prefs.includes(needle), needle);
});
test("Heltava Engine search extension is valid and clearly placeholder", () => {
  const m = JSON.parse(read("engine/gecko/overlay/browser/components/search/extensions/heltava/manifest.json"));
  assert.equal(m.chrome_settings_overrides.search_provider.name, "Heltava Engine");
  assert.ok(m.chrome_settings_overrides.search_provider.search_url.includes(".example"), "placeholder endpoint must stay .example until backend exists");
});
test("real patch registers about:heltava pages and component (generated from ESR128 tree)", () => {
  const patch = read("engine/gecko/patches/0001-heltava-about-pages-and-component.patch");
  for (const n of ["AboutRedirector.cpp", "heltava-home", "heltava-settings", "components.conf", '"heltava",']) assert.ok(patch.includes(n), n);
  const mc = read("engine/gecko/mozconfig.common"); assert.match(mc, /--with-app-name=heltava/); assert.match(mc, /--with-app-basename=Heltava/);
});
test("Heltava built-in theme + patch 0002 register it and load chrome CSS", () => {
  const m = JSON.parse(read("engine/gecko/overlay/browser/themes/addons/heltava/manifest.json"));
  assert.equal(m.browser_specific_settings.gecko.id, "heltava@themes.heltava");
  assert.equal(m.theme.colors.frame, "#141517"); assert.equal(m.theme.colors.tab_line, "#4f8cff");
  const patch = read("engine/gecko/patches/0002-heltava-theme-and-chrome-css.patch");
  for (const n of ["BuiltInThemeConfig.sys.mjs", "builtin-themes/heltava", "heltavaChrome.css", "browser.xhtml"]) assert.ok(patch.includes(n), n);
  assert.ok(read("engine/gecko/overlay/browser/app/profile/heltava.js").includes('heltava@themes.heltava'));
});
test("in-tree Heltava pages use real Gecko services", () => {
  const home = read("engine/gecko/overlay/browser/components/heltava/content/heltavaHome.xhtml");
  assert.ok(home.includes("Services.search") && home.includes("getSubmission"));
  const settings = read("engine/gecko/overlay/browser/components/heltava/content/heltavaSettings.xhtml");
  assert.ok(settings.includes("data-string-pref") && settings.includes("Services.prefs") || settings.includes("ChromeUtils.importESModule"));
});
test("setup wizard + extension manager pages and first-run patch (Phase 4)", () => {
  for (const n of ["heltava-setup", "heltava-extensions"]) assert.ok(read("engine/gecko/patches/0001-heltava-about-pages-and-component.patch").includes(n), n);
  assert.ok(read("engine/gecko/patches/0003-heltava-first-run-setup.patch").includes("openTrustedLinkIn"));
  assert.ok(read("engine/gecko/overlay/browser/components/heltava/content/heltavaExtensions.xhtml").includes("AddonManager"));
  assert.ok(read("engine/gecko/overlay/browser/components/heltava/content/heltavaSetup.xhtml").includes("heltava.setup.completed"));
  const mod = read("engine/gecko/overlay/browser/components/heltava/modules/HeltavaSetup.sys.mjs");
  assert.ok(mod.includes("getBoolPref")); assert.ok(!mod.includes("not wired"));
});
test("apply_overlay.py dry-run works on a skeleton tree and is honest without python-gecko", () => {
  const tmp = mkdtempSync(join(tmpdir(), "heltava-mc-"));
  try {
    mkdirSync(join(tmp, "browser/branding"), { recursive: true });
    mkdirSync(join(tmp, "browser/app/profile"), { recursive: true });
    writeFileSync(join(tmp, "mach"), ""); writeFileSync(join(tmp, "browser/app/profile/firefox.js"), "// skeleton\n");
    const out = execFileSync("python3", ["engine/scripts/apply_overlay.py", "--source", tmp, "--dry-run", "--allow-skeleton"], { encoding: "utf8" });
    assert.match(out, /DRY-RUN OK/); assert.match(out, /mozilla-esr128/);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});
test("apply_overlay.py refuses a non-mozilla-central target", () => {
  const tmp = mkdtempSync(join(tmpdir(), "heltava-notmc-"));
  try { assert.throws(() => execFileSync("python3", ["engine/scripts/apply_overlay.py", "--source", tmp], { encoding: "utf8", stdio: "pipe" })); }
  finally { rmSync(tmp, { recursive: true, force: true }); }
});
