// Heltava default preferences. apply_overlay.py appends this file (between markers)
// into the target tree's browser/app/profile/firefox.js, idempotently — the least
// invasive way to ship defaults before we carry a moz.build patch.
// --- Heltava identity / start ---
pref("browser.startup.page", 1);
pref("browser.startup.homepage", "about:heltava-home");
pref("browser.newtabpage.enabled", true);
pref("browser.newtabpage.activity-stream.enabled", false); // no sponsored/AI content surfaces
pref("browser.aboutwelcome.enabled", false);              // Heltava Setup replaces Firefox welcome
// --- Search: Heltava Engine first, traditional results only ---
pref("browser.search.defaultenginename", "Heltava Engine");
pref("browser.search.order.1", "Heltava Engine");
pref("browser.search.suggest.enabled", true);
// --- Privacy defaults (real Gecko enforcement once built) ---
pref("network.cookie.cookieBehavior", 1);                  // block third-party trackers cookies policy baseline
pref("privacy.trackingprotection.enabled", true);
pref("dom.security.https_only_mode", true);
pref("browser.contentblocking.category", "standard");
// --- No Mozilla services/telemetry/AI features ---
pref("toolkit.telemetry.enabled", false);
pref("datareporting.healthreport.uploadEnabled", false);
pref("browser.ml.enable", false);
pref("browser.ml.chat.enabled", false);
pref("extensions.pocket.enabled", false);
pref("browser.newtabpage.activity-stream.feeds.telemetry", false);
// --- Updates via Heltava infrastructure only ---
pref("app.update.enabled", false); // enabled when Heltava AUS + signing exist (updater/)
// --- UI: sharp/flat Heltava chrome theme hooks (browser/components/heltava) ---
pref("heltava.ui.theme", "dark");
pref("extensions.activeThemeID", "heltava@themes.heltava"); // Heltava built-in theme (browser/themes/addons/heltava)
pref("heltava.ui.accent", "#4f8cff");
pref("heltava.setup.completed", false);
