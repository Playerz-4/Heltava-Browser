/**
 * HeltavaPrefs — single access point for Heltava preferences inside Gecko.
 * Skeleton (0.2): API surface + defaults; callers are the about:heltava-* pages
 * and the setup wizard. No telemetry, no remote calls.
 */
export const HeltavaPrefs = {
  DEFAULTS: { theme: "dark", accent: "#4f8cff", compact: false },
  get(key, fallback) {
    // Port note: Services.prefs.getStringPref(`heltava.ui.${key}`, fallback)
    return fallback ?? this.DEFAULTS[key];
  },
  set(_key, _value) {
    // Port note: Services.prefs.setStringPref(...) + notify chrome theme observer.
    throw new Error("HeltavaPrefs.set: not wired until the ESR128 tree port (0.3)");
  },
};
