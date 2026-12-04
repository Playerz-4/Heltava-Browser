// Extension Store catalog. Production: fetched from a public GitHub repo (catalog.json in heltava/extensions-store).
// 0.1: bundled sample catalog. Extension RUNTIME is not implemented — Install is disabled, not faked.
export const CATALOG = [
  { id: "midnight-neon", name: "Midnight Neon", developer: "Heltava", version: "1.0.0", category: "Themes", desc: "Theme pack: neon colours, rounded UI, toolbar buttons, home shortcuts + custom CSS. No code, no permissions — install the .helx from the Extension Manager.", permissions: [], rating: "5.0", updated: "2026-12-01", customization: true },
  { id: "tab-sleeper", name: "Tab Sleeper", developer: "Heltava Labs", version: "1.2.0", category: "Productivity", desc: "Suspends inactive tabs to save memory.", permissions: ["tabs"], rating: "4.6", updated: "2026-11-18" },
  { id: "sharp-reader", name: "Sharp Reader", developer: "Independent", version: "0.9.4", category: "Reading", desc: "Distraction-free reading view with flat typography.", permissions: ["activeTab"], rating: "4.8", updated: "2026-11-30" },
  { id: "bookmark-vault", name: "Bookmark Vault", developer: "Heltava Labs", version: "2.0.1", category: "Organization", desc: "Tag, dedupe and archive bookmarks locally.", permissions: ["bookmarks", "storage"], rating: "4.4", updated: "2026-10-02" },
  { id: "image-tools", name: "Image Tools", developer: "Community", version: "1.0.7", category: "Images", desc: "View, copy and inspect image metadata.", permissions: ["activeTab", "clipboardWrite"], rating: "4.2", updated: "2026-09-14" },
  { id: "download-sorter", name: "Download Sorter", developer: "Community", version: "0.5.0", category: "Downloads", desc: "Sorts completed downloads into folders by type.", permissions: ["downloads"], rating: "4.1", updated: "2026-11-05" },
  { id: "focus-timer", name: "Focus Timer", developer: "Independent", version: "3.1.0", category: "Productivity", desc: "Simple Pomodoro timer in the toolbar.", permissions: ["notifications", "storage"], rating: "4.7", updated: "2026-11-22" },
];
export const CATEGORIES = ["All", ...new Set(CATALOG.map(e => e.category))];
export const INSTALLED_SEED = [
  { ...CATALOG[0], enabled: true, installed: true },
  { ...CATALOG[1], enabled: false, installed: true },
];
