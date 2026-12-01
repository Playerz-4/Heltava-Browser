/**
 * HeltavaPrefs — single access point for Heltava preferences inside Gecko.
 * In-tree implementation (Phase 4): backed by Services.prefs under heltava.*.
 */
const { Services } = ChromeUtils.importESModule("resource://gre/modules/Services.sys.mjs");
export const HeltavaPrefs = {
  DEFAULTS: { theme: "dark", accent: "#4f8cff", compact: false },
  get(key, fallback) {
    const name = `heltava.ui.${key}`;
    return Services.prefs.prefHasUserValue(name)
      ? Services.prefs.getStringPref(name)
      : (fallback ?? this.DEFAULTS[key]);
  },
  set(key, value) { Services.prefs.setStringPref(`heltava.ui.${key}`, String(value)); },
  getFlag(key, fallback = false) { return Services.prefs.getBoolPref(`heltava.${key}`, fallback); },
  setFlag(key, value) { Services.prefs.setBoolPref(`heltava.${key}`, Boolean(value)); },
};
