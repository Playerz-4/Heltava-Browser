# Registering about:heltava-* pages (manual patch points, ESR128)
The overlay alone cannot register `about:` pages — these small in-tree edits are
required on first port (kept as documented patch points, not fake .patch files):
1. `browser/components/about/AboutRedirector.cpp` — add entries:
   `heltava-home -> chrome://browser/content/heltava/heltavaHome.xhtml`,
   `heltava-settings -> chrome://browser/content/heltava/heltavaSettings.xhtml`
   (flags: URI_SAFE_FOR_UNTRUSTED_CONTENT | MAKE_LINKABLE as appropriate).
2. `browser/components/about/moz.build` / `nsAbout.h` equivalents per ESR128 layout.
3. `browser/base/content/browser.js` (or utilityOverlay) — apply `heltavaChrome.css`
   via the stylesheet service / theme hook chosen during the port.
4. `browser/components/moz.build` — add `heltava` to DIRS.
Each step gets verified by `./mach build` + `./mach mochitest` smoke tests on the build machine.
