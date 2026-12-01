// .helx package format: a ZIP containing manifest.json + resources. Validator is pure/testable.
// Example manifest: { "manifest_version":1, "name":"...", "version":"1.0.0", "developer":"...", "description":"...", "permissions":["tabs"], "icon":"icon.svg" }
export const ALLOWED_PERMISSIONS = ["activeTab","tabs","bookmarks","history","downloads","clipboardRead","clipboardWrite","storage","notifications"];
export function validateHelxManifest(m) {
  const errors = [];
  if (!m || typeof m !== "object") return { valid: false, errors: ["Manifest must be a JSON object"] };
  if (m.manifest_version !== 1) errors.push("manifest_version must be 1");
  if (!m.name) errors.push("name is required");
  if (!/^\d+\.\d+\.\d+$/.test(m.version || "")) errors.push("version must be semver (x.y.z)");
  if (!m.developer) errors.push("developer is required");
  for (const p of m.permissions || []) if (!ALLOWED_PERMISSIONS.includes(p)) errors.push(`Unknown / not-allowed permission: ${p}`);
  return { valid: errors.length === 0, errors };
}
export const SAMPLE_MANIFEST = { manifest_version: 1, name: "Example .helx", version: "1.0.0", developer: "Heltava", description: "Example extension manifest.", permissions: ["activeTab"] };
