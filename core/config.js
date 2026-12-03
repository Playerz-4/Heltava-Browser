// Heltava core configuration — pure module (no DOM), unit-testable.
export const VERSION = "1.3.10-alpha";
export const CHANNELS = ["stable", "beta", "nightly"];
export const DEFAULT_SETTINGS = {
  theme: "dark",            // dark | light | system
  accent: "#4f8cff",
  fontFamily: "system",     // system | serif | mono
  fontSize: 14,
  compactMode: false,
  showBookmarksBar: true,
  tabPosition: "top",       // top | bottom
  tabWidth: 180,
  showTabClose: true,
  pinnedTabsFirst: true,
  toolbar: { home: true, downloads: true, bookmarks: true, extensions: true, account: true, history: true },
  homepage: "heltava://home",
  newTabPage: "heltava://home",
  searchBarPosition: "center",
  startPageBackground: "none", // none | grid | plain
  searchProvider: "heltava",
  trackingProtection: "standard", // off | standard | strict (architecture only in 0.1)
  cookiePolicy: "standard",
  setupComplete: false,
  restoreSession: true,
  setupVersion: 1,
  updateChannel: "nightly",
  developerMode: false,
  useDevProxy: true, // prototype only: route pages via local dev proxy so sites that block iframes still load (server.mjs)
  experimentalTabColors: true,
};
export const ACCENTS = ["#4f8cff","#2ea043","#d29922","#f85149","#bc8cff","#39c5cf","#e5534b","#8b949e"];
export const STORAGE_KEY = "heltava.v0.1.settings";
export function mergeSettings(saved = {}) {
  const merged = structuredClone(DEFAULT_SETTINGS);
  for (const [k, v] of Object.entries(saved || {})) {
    if (v && typeof v === "object" && !Array.isArray(v) && merged[k] && typeof merged[k] === "object") Object.assign(merged[k], v);
    else if (k in merged) merged[k] = v;
  }
  return merged;
}
