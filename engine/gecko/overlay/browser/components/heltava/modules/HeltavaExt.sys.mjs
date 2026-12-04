/**
 * HeltavaExt — .helx runtime bridge (Phase 5, design + install path skeleton).
 * A .helx package is a ZIP whose manifest.json is a WebExtension-compatible manifest
 * constrained to Heltava's permission allowlist (extensions/manifest.js in the repo).
 * Installation path in Gecko: validate manifest -> explicit permission consent ->
 * AddonManager.getInstallForFile(file) -> install.install(). The extension then runs
 * as a normal WebExtension; Heltava's allowlist is enforced BEFORE handing the file
 * to AddonManager, and unknown permissions abort the install.
 * Status: not yet wired to about:heltava-extensions (needs first compiled build to
 * verify AddonManager install flows); validation logic mirrors the tested JS validator.
 */
export const HELX_PERMISSIONS = ["activeTab", "tabs", "bookmarks", "history", "downloads", "clipboardRead", "clipboardWrite", "storage", "notifications"];
export const HeltavaExt = {
  validateManifest(manifest) {
    const errors = [];
    if (manifest?.manifest_version !== 1 && manifest?.manifest_version !== 2) errors.push("Unsupported manifest_version");
    if (!manifest?.name) errors.push("name is required");
    if (!/^\d+\.\d+\.\d+$/.test(manifest?.version || "")) errors.push("version must be semver");
    for (const p of manifest?.permissions || []) if (!HELX_PERMISSIONS.includes(p)) errors.push(`Permission not allowed in .helx: ${p}`);
    return { valid: errors.length === 0, errors };
  },
  // TODO(first-build): install(file) via AddonManager.getInstallForFile + consent UI,
  // and map heltava manifest_version 1 fields onto the WebExtension manifest the
  // AddonManager expects. Until then .helx installation stays disabled in-tree.
};
