/**
 * HeltavaSetup — first-run wizard state for the Gecko build.
 * The wizard itself is about:heltava-setup (content/heltavaSetup.xhtml), opened by
 * BrowserGlue on first window load (patch 0003) when shouldRun() is true.
 */
const { Services } = ChromeUtils.importESModule("resource://gre/modules/Services.sys.mjs");
export const SETUP_STEPS = ["welcome", "appearance", "search", "account", "import", "toolbar", "privacy", "finish"];
export const HeltavaSetup = {
  steps: SETUP_STEPS,
  shouldRun() { return !Services.prefs.getBoolPref("heltava.setup.completed", false); },
  complete() { Services.prefs.setBoolPref("heltava.setup.completed", true); },
  reset() { Services.prefs.setBoolPref("heltava.setup.completed", false); },
};
