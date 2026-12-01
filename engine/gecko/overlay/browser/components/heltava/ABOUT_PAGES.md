# about:heltava-* registration — NOW A REAL PATCH (was: manual patch points)
`engine/gecko/patches/0001-heltava-about-pages-and-component.patch` was generated with
`git diff` against the real mozilla-esr128 tree at 7fb6801d6ff13f715506f80afcc5edb8bd2733b7
and verified to apply cleanly (`apply_overlay.py --with-patches`, idempotent). It:
1. adds `heltava-home` + `heltava-settings` entries to `browser/components/about/AboutRedirector.cpp`,
2. adds both to the `pages` list in `browser/components/about/components.conf`,
3. adds `"heltava"` to DIRS in `browser/components/moz.build`.
Still TODO at first compile: verify `./mach build` accepts the component moz.build/jar.mn,
wire `heltavaChrome.css` into the chrome theme, and port the settings/home page logic.
