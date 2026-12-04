# Heltava Architecture

## Technology stack — decision & rationale
**Production target: a fork of Mozilla `mozilla-central` (Gecko).** This is the only honest
route to a "Gecko-based, non-Firefox-branded" desktop browser today:
- GeckoView is Android-only. The old Gecko embedding APIs (gtkmozembed, XULRunner) are discontinued.
- Electron embeds **Chromium**, Tauri embeds the OS WebView (Edge WebView2/Chromium on Windows),
  Qt WebEngine and CEF are Chromium. All are explicitly excluded by the project brief.
- Firefox's own interface is HTML/CSS/JS (`browser.xhtml` + CSS + JS modules in `browser/`).

**Therefore the 0.1 Alpha prototype is built in vanilla HTML/CSS/JS** — the same technology as the
real Gecko UI — so tabs, toolbar, settings and setup-wizard components port into
`browser/components/` of the fork with minimal rewriting. No frameworks, no build step, no
dependencies: anything else (React etc.) would be thrown away at the fork boundary.

```
Heltava-Browser/
  index.html          prototype entry point
  browser/  core/     window notes · pure config/store (unit-tested, DOM-free where possible)
  engine/             Gecko fork layer (mozconfig, branding, patches) — future, see plan
  interface/          chrome CSS + JS: app (window), tabs, setup wizard, icons
  accounts/           Heltava Account — mock-auth (prototype only) + production design doc
  settings/ extensions/ downloads/ search/ updater/   feature modules, each with its own README
  resources/ tests/ docs/ .github/workflows/
```

## Status honesty rule
Every feature is labelled in-UI as **implemented (prototype)**, **simulated**, **placeholder**,
or **Gecko-build feature**. Buttons that cannot work yet are disabled with the reason, never decorative.
