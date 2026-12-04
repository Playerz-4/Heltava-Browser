// .helx package format: a ZIP containing manifest.json + resources. Validator is pure/testable.
// Example manifest: { "manifest_version":1, "name":"...", "version":"1.0.0", "developer":"...", "description":"...", "permissions":["tabs"], "icon":"icon.svg" }
// A manifest may also carry a declarative "customization" block (theme/UI/CSS — see customization.js):
// customization NEVER grants code execution, so it needs no permission entry.
import { validateCustomization, normalizeCustomization } from "./customization.js";
export const ALLOWED_PERMISSIONS = ["activeTab","tabs","bookmarks","history","downloads","clipboardRead","clipboardWrite","storage","notifications"];
export function validateHelxManifest(m) {
  const errors = [];
  if (!m || typeof m !== "object") return { valid: false, errors: ["Manifest must be a JSON object"] };
  if (m.manifest_version !== 1) errors.push("manifest_version must be 1");
  if (!m.name) errors.push("name is required");
  if (!/^\d+\.\d+\.\d+$/.test(m.version || "")) errors.push("version must be semver (x.y.z)");
  if (!m.developer) errors.push("developer is required");
  for (const p of m.permissions || []) if (!ALLOWED_PERMISSIONS.includes(p)) errors.push(`Unknown / not-allowed permission: ${p}`);
  errors.push(...validateCustomization(m));
  return { valid: errors.length === 0, errors };
}
export const SAMPLE_MANIFEST = { manifest_version: 1, name: "Example .helx", version: "1.0.0", developer: "Heltava", description: "Example extension manifest.", permissions: ["activeTab"] };
// Convert a validated manifest into an installable registry record (developer installs).
// Runtime note: extension code never executes; a "customization" block, when present,
// is applied declaratively by the shell while the record is enabled.
export function manifestToExtension(m) {
  const { valid, errors } = validateHelxManifest(m);
  if (!valid) throw new Error("Invalid .helx manifest: " + errors.join("; "));
  const id = m.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "@heltava.example";
  return { id, name: m.name, version: m.version, developer: m.developer, desc: m.description || "", permissions: [...(m.permissions || [])], customization: normalizeCustomization(m), enabled: false, installed: true, developerInstalled: true };
}
export const SAMPLE_THEME_MANIFEST = { manifest_version: 1, name: "Midnight Neon", version: "1.0.0", developer: "Heltava", description: "Theme pack demo: neon colours, extra toolbar buttons and home shortcuts.", permissions: [], customization: { theme: { accent: "#ff2ea6", bg: "#08080f", radius: 10 }, ui: { toolbarButtons: [{ id: "neon-store", label: "Extension Store", icon: "🛍", url: "heltava://store" }], homeShortcuts: [{ title: "GitHub", url: "https://github.com/", icon: "🐙" }], hero: { title: "Heltava Neon", tagline: "Your browser. Your colours." } } } };
