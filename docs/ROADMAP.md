# Roadmap
- **0.1.0 Alpha (this release)** — structure, sharp/flat UI, tabs, omnibox, homepage, settings,
  themes, account UI + mock auth, setup wizard, extension manager/store designs, downloads (simulated), CI.
- **0.2.0 Alpha (done except compile)** — Gecko fork skeleton: pinned ESR128, mozconfigs, overlay, build drivers, validated against the real tree. Remaining: first fetch+compile on a capable machine (50GB+/16GB+).
- **0.3.0 Alpha (this release)** — Branding/prefs/search/theme in the fork, all validated on the real ESR128 tree: Heltava built-in theme registered (patch 0002), chrome CSS loaded by browser.xhtml, about:heltava-home (SearchService) + about:heltava-settings (real pref bindings) functional, developer .helx installs in the prototype. Still pending: first compile.
- **0.4.0 Alpha (this release)** — Phase 4 chrome port in-tree: about:heltava-setup wizard (BrowserGlue first-run hook, patch 0003), about:heltava-extensions (real AddonManager), HeltavaPrefs/HeltavaSetup modules implemented, prototype session restore.
- **0.5.0 Alpha (this release)** — Phase 5 groundwork: .helx package parser + consent install (prototype), Ed25519 update-manifest signing tooling (`updater/release.mjs`, tested), account dev server + client (scrypt, tested). Remaining for Beta: first compiled Gecko build, .helx execution runtime, live update endpoint, hardened account service.
- **1.0.0 Stable** — account server + sync, Heltava Engine backend, signed Windows installer; Linux/macOS follow.
