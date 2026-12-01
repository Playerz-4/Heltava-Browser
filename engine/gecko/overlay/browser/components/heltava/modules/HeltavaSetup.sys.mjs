/**
 * HeltavaSetup — first-run wizard state machine for the Gecko build.
 * Mirrors the prototype wizard's 8 steps (interface/js/setup.js STEPS) so the
 * flow, draft persistence and "setup completed" flag behave identically.
 * In-tree, the wizard renders as a chrome window on first run when
 * pref `heltava.setup.completed` is false.
 */
export const SETUP_STEPS = ["welcome", "appearance", "search", "account", "import", "toolbar", "privacy", "finish"];
export const HeltavaSetup = {
  steps: SETUP_STEPS,
  shouldRun(prefs) { return !prefs.get("setup.completed", false); },
  // Port note: open chrome://browser/content/heltava/heltavaHome.xhtml-based wizard window;
  // on finish set heltava.setup.completed=true. Account step must stay optional.
};
