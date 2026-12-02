// Heltava Browser — main window (0.1 Alpha prototype shell).
// ⚠ This is the UI prototype: internal pages are real HTML/JS; web pages load in an <iframe>.
// Production renders with Gecko (mozilla-central fork) — iframes cannot replace that: many sites
// send X-Frame-Options and no browser chrome features exist here. See docs/GECKO_INTEGRATION_PLAN.md.
import { store } from "../../core/store.js";
import { parseBookmarksHTML, mergeBookmarks } from "../../core/bookmarks-import.js";
import { VERSION, ACCENTS, mergeSettings } from "../../core/config.js";
import { PROVIDERS, HeltavaEngineProvider, searchDemoIndex, looksLikeUrl, normalizeUrl, CATEGORIES } from "../../search/providers.js";
import { TabManager, TAB_COLORS } from "./tabs.js";
import { LOGO_SVG, EXT_ICONS } from "./icons.js";
import { mockAuth, ACCOUNT_REQUIRED_FEATURES } from "../../accounts/mock-auth.js";
import { HeltavaAccountClient } from "../../accounts/client.js";
import { deriveSyncKey, SyncEngine } from "../../accounts/sync.js";
const accountClient = () => { const u = store.get("account.serverUrl", ""); return u ? new HeltavaAccountClient(u) : null; };
let syncKey = null; // in-memory only; derived from the account password at sign-in, never persisted
import { CATALOG, CATEGORIES as EXT_CATS, INSTALLED_SEED } from "../../extensions/catalog.js";
import { validateHelxManifest, SAMPLE_MANIFEST, SAMPLE_THEME_MANIFEST, manifestToExtension } from "../../extensions/manifest.js";
import { parseHelx } from "../../extensions/helx-package.js";
import { THEME_TOKENS, customizationSummary } from "../../extensions/customization.js";
import { DownloadManager, fmtBytes } from "../../downloads/manager.js";
import { Updater } from "../../updater/updater.js";
import { runSetup } from "./setup.js";

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let settings = store.getSettings();
let bookmarks = store.get("bookmarks", [
  { title: "MDN Web Docs", url: "https://developer.mozilla.org/" },
  { title: "OpenStreetMap", url: "https://www.openstreetmap.org/" },
  { title: "Internet Archive", url: "https://archive.org/" },
]);
let historyLog = store.get("history", []);
if (!store.get("extensions.installed")) store.set("extensions.installed", INSTALLED_SEED);
const tabs = new TabManager();
const downloads = new DownloadManager(() => renderDownloads());
const titleFor = url => url.startsWith("heltava://") ? ({ "heltava://home": "New Tab", "heltava://settings": "Settings", "heltava://extensions": "Extension Manager", "heltava://store": "Extension Store", "heltava://account": "Heltava Account", "heltava://downloads": "Downloads", "heltava://history": "History", "heltava://about": "About Heltava" }[url.split("?")[0]] || "Heltava") : (() => { try { return new URL(url).hostname; } catch { return url; } })();

/* ---------------- settings / theme ---------------- */
function resolvedTheme() { return settings.theme === "system" ? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark") : settings.theme; }
function applySettings() {
  document.documentElement.dataset.theme = resolvedTheme();
  document.documentElement.style.setProperty("--accent", settings.accent);
  document.documentElement.style.setProperty("--tab-width", settings.tabWidth + "px");
  document.documentElement.style.setProperty("--font-size", settings.fontSize + "px");
  document.documentElement.style.setProperty("--font", settings.fontFamily === "serif" ? "Georgia,serif" : settings.fontFamily === "mono" ? "Consolas,monospace" : 'system-ui,"Segoe UI",Arial,sans-serif');
  document.body.classList.toggle("compact", settings.compactMode);
  document.body.classList.toggle("tabs-bottom", settings.tabPosition === "bottom");
  $("#bookmarksbar").style.display = settings.showBookmarksBar ? "" : "none";
  store.saveSettings(settings); applyHelxCustomizations(); renderNavButtons(); renderTabbar(); renderBookmarksBar();
}
const patch = p => { settings = { ...settings, ...p }; applySettings(); };

/* ---------------- .helx customization engine (declarative, no code runs) ---------------- */
function enabledExtensions() { return store.get("extensions.installed", INSTALLED_SEED).filter(x => x.enabled); }
// Applies enabled packages' theme tokens, layout overrides and sanitized CSS on
// top of the user's own settings. Recomputed from the registry on every call,
// so disabling/uninstalling a package cleanly reverts everything it changed.
function applyHelxCustomizations() {
  const root = document.documentElement, fontStack = f => f === "serif" ? "Georgia,serif" : f === "mono" ? "Consolas,monospace" : 'system-ui,"Segoe UI",Arial,sans-serif';
  // reset to the settings-derived base first
  root.style.setProperty("--accent", settings.accent);
  root.style.setProperty("--tab-width", settings.tabWidth + "px");
  root.style.setProperty("--font-size", settings.fontSize + "px");
  root.style.setProperty("--font", fontStack(settings.fontFamily));
  for (const v of Object.values(THEME_TOKENS)) if (v !== "--accent") root.style.removeProperty(v);
  root.style.removeProperty("--radius");
  document.querySelectorAll("style[data-helx]").forEach(s => s.remove());
  let compact = settings.compactMode, tabsBottom = settings.tabPosition === "bottom";
  for (const ext of enabledExtensions()) {
    const t = ext.customization?.theme || {};
    for (const [k, val] of Object.entries(t)) {
      if (THEME_TOKENS[k]) root.style.setProperty(THEME_TOKENS[k], val);
      else if (k === "radius") root.style.setProperty("--radius", val + "px");
      else if (k === "tabWidth") root.style.setProperty("--tab-width", val + "px");
      else if (k === "fontSize") root.style.setProperty("--font-size", val + "px");
      else if (k === "fontFamily") root.style.setProperty("--font", fontStack(val));
      else if (k === "compact") compact = val;
      else if (k === "tabPosition") tabsBottom = val === "bottom";
    }
    if (ext.customCss) { const st = document.createElement("style"); st.dataset.helx = ext.id; st.textContent = ext.customCss; document.head.appendChild(st); }
  }
  document.body.classList.toggle("compact", compact);
  document.body.classList.toggle("tabs-bottom", tabsBottom);
}

/* ---------------- navigation ---------------- */
function navigate(input, { push = true } = {}) {
  const tab = tabs.active; if (!tab) return;
  let url = input.trim(); if (!url) return;
  if (!looksLikeUrl(url)) { // search query
    const p = PROVIDERS[settings.searchProvider] || PROVIDERS.heltava;
    url = p.id === "heltava" ? p.buildSearchUrl(url) : p.buildSearchUrl(url);
  } else url = normalizeUrl(url);
  if (push) tab.navigate(url); else { tab.url = url; }
  tab.title = titleFor(url);
  if (!tab.private && !url.startsWith("heltava://")) { historyLog.unshift({ url, title: tab.title, at: Date.now() }); historyLog = historyLog.slice(0, 500); store.set("history", historyLog); }
  renderAll();
}
function renderAll() { renderTabbar(); renderNavButtons(); renderContent(); updateOmnibox(); $("#status-url").textContent = tabs.active ? (tabs.active.private ? "Private tab — history not saved · " : "") + tabs.active.url : ""; }
function updateOmnibox() { const t = tabs.active; $("#omnibox").value = t ? (t.url === "heltava://home" ? "" : t.url) : ""; $("#bookmark-star").textContent = t && bookmarks.some(b => b.url === t.url) ? "★" : "☆"; $("#back-btn").disabled = !t?.canBack; $("#fwd-btn").disabled = !t?.canForward; }

function renderTabbar() {
  const el = $("#tabs"); if (!el) return; el.innerHTML = "";
  for (const t of tabs.tabs) {
    const d = document.createElement("div"); d.className = "tab" + (t.id === tabs.activeId ? " active" : "") + (t.pinned ? " pinned" : "");
    if (t.color) d.style.setProperty("--tab-accent", t.color);
    d.draggable = true; d.title = t.url;
    d.innerHTML = `${t.pinned ? '<span class="pin">📌</span>' : ""}${t.group ? `<span class="tag" style="border-color:${t.group.color};color:${t.group.color}" title="Group: ${esc(t.group.name)}">${esc(t.group.name)}</span>` : ""}<span>${t.private ? "🕶" : t.favicon}</span><span class="t-title">${esc(t.title)}</span>${settings.showTabClose && !t.pinned ? '<button class="t-close" aria-label="Close tab">×</button>' : ""}`;
    d.onclick = e => { if (!e.target.classList.contains("t-close")) tabs.activate(t.id); };
    d.querySelector(".t-close")?.addEventListener("click", () => tabs.close(t.id));
    d.oncontextmenu = e => { e.preventDefault(); tabContextMenu(e, t); };
    d.ondragstart = e => e.dataTransfer.setData("text/plain", t.id);
    d.ondragover = e => e.preventDefault();
    d.ondrop = e => { e.preventDefault(); tabs.move(+e.dataTransfer.getData("text/plain"), t.id); };
    el.appendChild(d);
  }
}
function tabContextMenu(e, t) {
  closeMenus();
  const m = document.createElement("div"); m.className = "menu"; m.style.left = e.clientX + "px"; m.style.top = e.clientY + "px";
  m.innerHTML = `<button data-a="new">New Tab</button><button data-a="dup">Duplicate Tab</button><button data-a="pin">${t.pinned ? "Unpin Tab" : "Pin Tab"}</button><hr>
    <div class="small muted" style="padding:4px 10px">Tab group</div>
    <div style="padding:0 6px 6px">${[["Research","#2ea043"],["Work","#4f8cff"],["Personal","#bc8cff"]].map(([n,c])=>`<button data-g="${n}" data-gc="${c}" style="display:inline-block;width:auto">${n}</button>`).join("")} <button data-g="__new" style="display:inline-block;width:auto">New group…</button> ${t.group?'<button data-g="" style="display:inline-block;width:auto">Remove from group</button>':""}</div>
    <div class="small muted" style="padding:4px 10px">Tab colour</div>
    <div style="display:flex;gap:4px;padding:2px 10px 6px"><span class="swatch" data-c="" style="background:var(--surface3)" title="Default"></span>${TAB_COLORS.map(c => `<span class="swatch" data-c="${c}" style="background:${c}"></span>`).join("")}</div><hr>
    <button data-a="close">Close Tab</button><button data-a="closeOthers">Close Other Tabs</button>`;
  document.body.appendChild(m);
  m.onclick = ev => { const a = ev.target.dataset.a, c = ev.target.dataset.c, g = ev.target.dataset.g;
    if (g !== undefined) { if (g === "__new") { const name = prompt("Group name:"); if (name) tabs.setGroup(t.id, { name, color: TAB_COLORS[name.length % TAB_COLORS.length] }); } else tabs.setGroup(t.id, g ? { name: g, color: ev.target.dataset.gc } : null); }
    else if (c !== undefined) { t.color = c || null; }
    else if (a === "new") tabs.add(settings.newTabPage);
    else if (a === "dup") tabs.duplicate(t.id);
    else if (a === "pin") tabs.togglePin(t.id);
    else if (a === "close") tabs.close(t.id);
    else if (a === "closeOthers") { tabs.tabs.filter(x => x.id !== t.id && !x.pinned).forEach(x => tabs.close(x.id)); tabs.activate(t.id); }
    closeMenus(); tabs.emit(); };
}
function renderNavButtons() {
  const host = $("#nav-optional"); if (!host) return; host.innerHTML = "";
  const defs = [["downloads", "⇩", "Downloads", () => togglePanel("downloads")], ["extensions", "🧩", "Extensions", () => navigate("heltava://extensions")], ["account", "👤", "Heltava Account", () => togglePanel("account")], ["history", "↺", "History", () => navigate("heltava://history")], ["bookmarks", "▤", "Bookmarks", () => togglePanel("bookmarks")]];
  // bookmarks button in spec toolbar-list toggles bookmarks panel; bookmark-star inside omnibox bookmarks the page
  for (const [k, ico, label, fn] of defs) if (settings.toolbar[k]) { const b = document.createElement("button"); b.className = "nav-btn"; b.textContent = ico; b.title = label; b.setAttribute("aria-label", label); b.onclick = fn; host.appendChild(b); }
  // .helx toolbar buttons added by enabled customization packages
  for (const ext of enabledExtensions()) for (const b of ext.customization?.ui?.toolbarButtons || []) { const btn = document.createElement("button"); btn.className = "nav-btn helx-btn"; btn.textContent = b.icon; btn.title = `${b.label} · via ${ext.name}`; btn.setAttribute("aria-label", b.label); btn.onclick = () => navigate(b.url); host.appendChild(btn); }
  $("#home-btn").style.display = settings.toolbar.home ? "" : "none";
}
function renderBookmarksBar() { const el = $("#bookmarksbar"); if (!el) return; el.innerHTML = bookmarks.map((b, i) => `<button data-i="${i}" title="${esc(b.url)}">☆ ${esc(b.title)}</button>`).join("") || '<span class="small muted" style="padding:2px 4px">No bookmarks yet — press Ctrl+D or the ☆ in the address bar.</span>';
  el.querySelectorAll("button").forEach(b => b.onclick = () => navigate(bookmarks[+b.dataset.i].url)); }

/* ---------------- content / internal pages ---------------- */
function renderContent() {
  const t = tabs.active, c = $("#content"); if (!t || !c) return;
  closeMenus();
  if (!t.url.startsWith("heltava://")) {
    const src = settings.useDevProxy ? `/proxy?url=${encodeURIComponent(t.url)}` : t.url;
    c.innerHTML = `<div style="flex:1;display:flex;flex-direction:column"><div class="notice warn small" style="margin:0;border-left:none;border-right:none;border-top:none">${settings.useDevProxy ? "Dev browsing proxy ON: pages load through the local Heltava dev server (links rewritten, framing headers dropped). Heavy JS apps may still break — native rendering arrives with Gecko." : "Direct iframe mode: sites with X-Frame-Options will refuse to load here. Enable the dev proxy in Settings → Advanced."} <a href="${esc(t.url)}" target="_blank" rel="noopener">Open externally ↗</a></div><iframe id="page-frame" src="${esc(src)}" title="${esc(t.title)}"></iframe></div>`;
    return;
  }
  const [path, qs] = t.url.split("?"); const q = new URLSearchParams(qs || "");
  const page = document.createElement("div"); page.className = "page"; c.innerHTML = ""; c.appendChild(page);
  ({ "heltava://home": () => homePage(page), "heltava://search": () => searchPage(page, q), "heltava://settings": () => settingsPage(page, q.get("section") || "general"), "heltava://extensions": () => extensionsPage(page), "heltava://store": () => storePage(page), "heltava://account": () => accountPage(page, q.get("mode") || "welcome"), "heltava://downloads": () => downloadsPage(page), "heltava://history": () => historyPage(page), "heltava://about": () => aboutPage(page) }[path] || (() => homePage(page)))();
}
function homePage(el) {
  const custs = enabledExtensions().map(x => x.customization).filter(Boolean);
  const hero = [...custs].reverse().map(c => c.ui?.hero).find(h => h && (h.title || h.tagline)) || {};
  const extShortcuts = custs.flatMap(c => (c.ui?.homeShortcuts || []).map(s => [s.title, s.url, s.icon]));
  el.innerHTML = `<div class="page-inner"><div class="hero">${LOGO_SVG(56)}<h1 style="font-size:30px;margin-top:12px">${esc(hero.title || "Heltava")}</h1><p class="muted">${esc(hero.tagline || "Your browser. Your experience.")}</p>
  <form class="big-search" id="home-search"><input type="text" placeholder="Search with ${esc((PROVIDERS[settings.searchProvider]||{}).name || "Heltava Engine")} or type a URL" aria-label="Search"><button class="primary">Search</button></form>
  <p class="small muted">Heltava Engine: traditional search results. No AI answers.</p></div>
  <div class="shortcuts">${[["MDN Web Docs","https://developer.mozilla.org/","▤"],["OpenStreetMap","heltava://search?q=maps&cat=maps","◎"],["Extension Store","heltava://store","🧩"],["Settings","heltava://settings","⚙"],["Downloads","heltava://downloads","⇩"],["About","heltava://about","ⓘ"], ...extShortcuts].map(([n,u,i])=>`<div class="shortcut" data-u="${u}"><span class="sc-ico">${i}</span>${n}</div>`).join("")}</div>
  ${settings.searchBarPosition === "bottom" ? "" : ""}<div class="notice small" style="max-width:640px;margin:30px auto">Heltava ${VERSION} — prototype shell. Gecko integration is <strong>not</strong> complete; pages here use an iframe viewport. See About → Gecko status.</div></div>`;
  el.querySelector("#home-search").onsubmit = e => { e.preventDefault(); navigate(e.target.querySelector("input").value); };
  el.querySelectorAll(".shortcut").forEach(s => s.onclick = () => navigate(s.dataset.u));
}
function wireSearchResults(el, query) {
  el.querySelector("#s-form").onsubmit = e => { e.preventDefault(); navigate("heltava://search?q=" + encodeURIComponent(e.target.querySelector("input").value)); };
  el.querySelectorAll(".catbar button").forEach(b => b.onclick = () => navigate(`heltava://search?q=${encodeURIComponent(query)}&cat=${b.dataset.c}`));
  el.querySelectorAll("[data-u]").forEach(a => a.onclick = e => { e.preventDefault(); navigate(a.dataset.u); });
}
function searchPage(el, q) {
  const query = q.get("q") || "", cat = q.get("cat") || "all";
  if (settings.searchProvider !== "heltava") { el.innerHTML = `<div class="page-inner"><h1>Search</h1><p>Your provider is <strong>${esc(settings.searchProvider)}</strong>. <a href="${esc(PROVIDERS[settings.searchProvider].buildSearchUrl(query))}" target="_blank" rel="noopener">Open results on ${esc(settings.searchProvider)} ↗</a></p></div>`; return; }
  const backendUrl = store.get("search.backendUrl", "");
  if (backendUrl) { // live Heltava Engine backend — render asynchronously
    el.innerHTML = `<div class="page-inner"><h1>Searching Heltava Engine…</h1><p class="muted">Backend: ${esc(backendUrl)}</p></div>`;
    new HeltavaEngineProvider(backendUrl).fetchResults(query, cat).then(data => {
      el.innerHTML = `<div class="page-inner"><form class="big-search" id="s-form" style="margin:0"><input type="text" value="${esc(query)}" aria-label="Search Heltava Engine"><button class="primary">Search</button></form>
      <div class="catbar">${CATEGORIES.map(c => `<button data-c="${c}" class="${c===cat?"on":""}">${c[0].toUpperCase()+c.slice(1)}</button>`).join("")}</div>
      <div class="notice small">Results from the Heltava Engine backend at <strong>${esc(backendUrl)}</strong> (seed corpus — not a web-scale index). No AI-generated answers.</div>
      ${data.results.length ? data.results.map(r => `<div class="result"><a class="r-title" href="${esc(r.url)}" data-u="${esc(r.url)}">${esc(r.title)}</a><div class="r-url">${esc(r.url)}</div><div>${esc(r.desc)}</div></div>`).join("") : `<p>No results in the backend index for “${esc(query)}”.</p>`}</div>`;
      wireSearchResults(el, query);
    }).catch(err => { el.innerHTML = `<div class="page-inner"><div class="notice danger">Heltava Engine backend unreachable (${esc(err.message)}). Showing the offline demo index instead.</div></div>` + ""; searchPageDemo(el, query, cat); });
    return;
  }
  searchPageDemo(el, query, cat);
}
function searchPageDemo(el, query, cat) {
  const results = cat === "all" ? searchDemoIndex(query) : [];
  el.innerHTML = `<div class="page-inner"><form class="big-search" id="s-form" style="margin:0"><input type="text" value="${esc(query)}" aria-label="Search Heltava Engine"><button class="primary">Search</button></form>
  <div class="catbar">${CATEGORIES.map(c => `<button data-c="${c}" class="${c===cat?"on":""}">${c[0].toUpperCase()+c.slice(1)}</button>`).join("")}</div>
  <div class="notice warn small"><strong>Heltava Engine backend is not connected yet.</strong> Results below come from a small bundled demo index — this is not a real web index, and categories other than “All” have no backend data yet. No AI-generated answers are shown, by design.</div>
  ${cat !== "all" ? `<p class="muted">The “${esc(cat)}” category will query the Heltava Engine backend when it exists.</p>` :
    results.length ? results.map(r => `<div class="result"><a class="r-title" href="${esc(r.url)}" data-u="${esc(r.url)}">${esc(r.title)}</a><div class="r-url">${esc(r.url)}</div><div>${esc(r.desc)}</div></div>`).join("") : `<p>No demo-index results for “${esc(query)}”. Try: gecko, rust, html, maps, books…</p>
    <p><a href="https://duckduckgo.com/?q=${encodeURIComponent(query)}" target="_blank" rel="noopener">Search the web on DuckDuckGo ↗</a> (external)</p>`}</div>`;
  el.querySelector("#s-form").onsubmit = e => { e.preventDefault(); navigate("heltava://search?q=" + encodeURIComponent(e.target.querySelector("input").value)); };
  el.querySelectorAll(".catbar button").forEach(b => b.onclick = () => navigate(`heltava://search?q=${encodeURIComponent(query)}&cat=${b.dataset.c}`));
  el.querySelectorAll("[data-u]").forEach(a => a.onclick = e => { e.preventDefault(); navigate(a.dataset.u); });
}
function historyPage(el) {
  el.innerHTML = `<div class="page-inner"><h1>History</h1><p><button id="clear-h">Clear browsing history</button></p>
  ${historyLog.length ? historyLog.map(h => `<div class="result"><a class="r-title" href="#" data-u="${esc(h.url)}">${esc(h.title)}</a><div class="r-url">${esc(h.url)}</div><div class="small muted">${new Date(h.at).toLocaleString()}</div></div>`).join("") : '<p class="muted">No history yet in this profile.</p>'}</div>`;
  el.querySelector("#clear-h").onclick = () => { historyLog = []; store.set("history", []); renderContent(); };
  el.querySelectorAll("[data-u]").forEach(a => a.onclick = e => { e.preventDefault(); navigate(a.dataset.u); });
}

/* ---------------- settings page ---------------- */
function settingsPage(el, section) {
  const sections = [["general","General"],["appearance","Appearance"],["tabs","Tabs"],["toolbar","Toolbar"],["homepage","Homepage"],["search","Search"],["privacy","Privacy & Security"],["advanced","Advanced"],["about","About"]];
  el.innerHTML = `<div class="settings-grid"><nav class="side">${sections.map(([id,n])=>`<button data-s="${id}" class="${section===id?"on":""}">${n}</button>`).join("")}</nav><div class="set-main" id="set-main"></div></div>`;
  el.querySelectorAll(".side button").forEach(b => b.onclick = () => navigate("heltava://settings?section=" + b.dataset.s));
  const m = el.querySelector("#set-main"), s = settings;
  const row = (label, control, hint="") => `<div class="row"><label>${label}${hint?`<div class="small muted">${hint}</div>`:""}</label>${control}</div>`;
  const sel = (id, opts, val) => `<select id="${id}">${opts.map(([v,n])=>`<option value="${v}" ${v===val?"selected":""}>${n}</option>`).join("")}</select>`;
  const chk = (id, val) => `<span class="switch"><input type="checkbox" id="${id}" ${val?"checked":""}><i></i></span>`;
  if (section === "general") m.innerHTML = `<h1>General</h1>
    ${row("Update channel", sel("g-chan", [["stable","Stable"],["beta","Beta"],["nightly","Nightly"]], s.updateChannel), "Semantic versioning. No update endpoint is configured in 0.1 — see About.")}
    ${row("Restore previous session on startup", chk("g-session", s.restoreSession), "Private tabs are never restored.")}
    ${row("Import bookmarks (HTML)", '<input type="file" id="g-import" accept=".html,.htm,text/html"> <span id="g-import-r" class="small"></span>', "Exports from Firefox/Chrome/Edge. Read locally; only http/https links; duplicates skipped.")}
    ${row("Restart Heltava Setup", '<button id="g-resetup">Restart setup wizard</button>', "Runs the first-time setup again.")}
    ${row("Restore default settings", '<button id="g-def">Restore defaults</button>')}`;
  if (section === "appearance") m.innerHTML = `<h1>Appearance</h1>
    ${row("Theme", sel("a-theme", [["dark","Dark"],["light","Light"],["system","System"]], s.theme))}
    ${row("Accent colour", `<span class="swatches">${ACCENTS.map(a=>`<span class="swatch ${s.accent===a?"on":""}" data-a="${a}" style="background:${a}"></span>`).join("")}</span>`)}
    ${row("Font", sel("a-font", [["system","System UI"],["serif","Serif"],["mono","Monospace"]], s.fontFamily))}
    ${row("Interface font size", `<input type="range" id="a-fs" min="12" max="18" value="${s.fontSize}"> <span>${s.fontSize}px</span>`)}
    ${row("Compact mode", chk("a-compact", s.compactMode), "Smaller toolbar and tabs.")}
    ${row("Show bookmarks bar", chk("a-bmbar", s.showBookmarksBar))}`;
  if (section === "tabs") m.innerHTML = `<h1>Tabs</h1>
    ${row("Tab position", sel("t-pos", [["top","Top"],["bottom","Bottom"]], s.tabPosition))}
    ${row("Tab width", `<input type="range" id="t-w" min="120" max="260" value="${s.tabWidth}"> <span>${s.tabWidth}px</span>`)}
    ${row("Show tab close buttons", chk("t-close", s.showTabClose))}
    <p class="muted small">Also available: right-click a tab for Duplicate, Pin, custom tab colours and Close Others. Drag tabs to reorder. <span class="tag">Implemented in prototype</span></p>`;
  if (section === "toolbar") m.innerHTML = `<h1>Toolbar</h1><p class="muted">Show or hide toolbar buttons. Takes effect immediately.</p>
    ${[["home","Home"],["downloads","Downloads"],["bookmarks","Bookmarks"],["extensions","Extensions"],["account","Account"],["history","History"]].map(([k,n])=>row(n, chk("tb-"+k, s.toolbar[k]))).join("")}
    ${row("Compact mode", chk("tb-compact", s.compactMode))}`;
  if (section === "homepage") m.innerHTML = `<h1>Homepage</h1>
    ${row("Homepage / New Tab page", `<input type="text" id="h-home" value="${esc(s.homepage)}" style="width:280px">`, "Use heltava://home or any URL.")}
    ${row("Start-page background", sel("h-bg", [["none","None (flat)"],["plain","Plain colour"],["grid","Grid pattern (CSS)"]], s.startPageBackground))}
    ${row("Search bar position", sel("h-sp", [["center","Centre"],["top","Top"]], s.searchBarPosition))}`;
  if (section === "search") m.innerHTML = `<h1>Search</h1>
    ${row("Default search engine", sel("s-prov", Object.values(PROVIDERS).map(p=>[p.id,p.name]), s.searchProvider), "Heltava Engine = traditional results, no AI answers. Its backend is not connected in 0.1 (demo index). External providers open their own results pages.")}
    ${row("Heltava Engine backend URL", `<input type="url" id="s-backend" placeholder="http://localhost:8788" value="${esc(store.get("search.backendUrl",""))}" style="width:260px">`, "Dev backend: <code>node search/backend/server.mjs</code>. Empty = offline demo index.")}
    <p><a href="heltava://search?q=gecko" id="s-test">Test Heltava Engine →</a></p>`;
  if (section === "privacy") m.innerHTML = `<h1>Privacy &amp; Security</h1>
    ${row("Tracking protection", sel("p-track", [["off","Off"],["standard","Standard"],["strict","Strict"]], s.trackingProtection), "Preference saved. The blocking engine ships with the Gecko build — not active in this prototype.")}
    ${row("Cookies", sel("p-cookie", [["standard","Standard"],["block-third-party","Block third-party"],["allow-all","Allow all"]], s.cookiePolicy), "Enforced by Gecko cookie policy in production.")}
    ${row("Private browsing", '<button id="p-priv">Open private tab (Ctrl+Shift+P)</button>', "Private tabs do not save history in this prototype.")}
    <div class="notice small">Website permissions, pop-up controls, HTTPS-Only mode and the OS credential store are <strong>Gecko-build features</strong> — designed in docs/PRIVACY_AND_SECURITY.md, not claimed as working here. No security guarantees are invented.</div>`;
  if (section === "advanced") m.innerHTML = `<h1>Advanced</h1>
    ${row("Extension developer mode", chk("v-dev", s.developerMode), "Shows the .helx manifest validator in the Extension Manager.")}
    ${row("Dev browsing proxy", chk("v-proxy", s.useDevProxy), "Prototype only: load pages via the local dev server (server.mjs /proxy) so iframe-blocking sites still open. The Gecko build renders natively and deletes this.")}
    ${row("Heltava Account server URL", `<input type="url" id="v-acct" placeholder="http://localhost:8787" value="${esc(store.get("account.serverUrl",""))}" style="width:240px">`, "Dev accounts server (accounts/server). Empty = local mock auth.")}
    ${row("Diagnostics", '<button id="v-diag">Copy diagnostics</button>', `Version, channel, settings and tab count — no browsing data.`)}
    <div class="notice small">Experimental features are gated behind this section. None are enabled silently.</div>`;
  if (section === "about") return aboutPage(m);
  const on = (id, ev, fn) => { const n = m.querySelector("#"+id); if (n) n.addEventListener(ev, fn); };
  { const fi = m.querySelector("#g-import"); if (fi) fi.onchange = async () => { const out = m.querySelector("#g-import-r"); try { const parsed = parseBookmarksHTML(await fi.files[0].text()); const r = mergeBookmarks(bookmarks, parsed); bookmarks = r.merged; store.set("bookmarks", bookmarks); renderBookmarksBar(); out.textContent = `✓ ${r.added} imported (${parsed.length - r.added} duplicates)`; } catch { out.textContent = "Could not read that file."; } }; }
  on("g-session","change",e=>patch({restoreSession:e.target.checked})); on("g-chan","change",e=>patch({updateChannel:e.target.value})); on("g-resetup","click",()=>{ settings.setupComplete=false; store.saveSettings(settings); location.reload(); });
  on("g-def","click",()=>{ localStorage.removeItem("heltava.v0.1.settings"); location.reload(); });
  on("a-theme","change",e=>patch({theme:e.target.value})); on("a-font","change",e=>patch({fontFamily:e.target.value}));
  on("a-fs","input",e=>patch({fontSize:+e.target.value})); on("a-compact","change",e=>patch({compactMode:e.target.checked})); on("a-bmbar","change",e=>patch({showBookmarksBar:e.target.checked}));
  m.querySelectorAll(".swatch").forEach(w=>w.onclick=()=>patch({accent:w.dataset.a}));
  on("t-pos","change",e=>patch({tabPosition:e.target.value})); on("t-w","input",e=>patch({tabWidth:+e.target.value})); on("t-close","change",e=>patch({showTabClose:e.target.checked}));
  ["home","downloads","bookmarks","extensions","account","history"].forEach(k=>on("tb-"+k,"change",e=>{ settings.toolbar={...settings.toolbar,[k]:e.target.checked}; applySettings(); }));
  on("tb-compact","change",e=>patch({compactMode:e.target.checked}));
  on("h-home","change",e=>{ patch({homepage:e.target.value, newTabPage:e.target.value}); }); on("h-bg","change",e=>patch({startPageBackground:e.target.value})); on("h-sp","change",e=>patch({searchBarPosition:e.target.value}));
  on("s-backend","change",e=>{ store.set("search.backendUrl", e.target.value.trim()); }); on("s-prov","change",e=>patch({searchProvider:e.target.value})); m.querySelector("#s-test")?.addEventListener("click",e=>{e.preventDefault();navigate("heltava://search?q=gecko");});
  on("p-track","change",e=>patch({trackingProtection:e.target.value})); on("p-cookie","change",e=>patch({cookiePolicy:e.target.value})); on("p-priv","click",()=>newPrivateTab());
  on("v-acct","change",e=>{ store.set("account.serverUrl", e.target.value.trim()); }); on("v-dev","change",e=>patch({developerMode:e.target.checked})); on("v-proxy","change",e=>{ patch({useDevProxy:e.target.checked}); renderContent(); }); on("v-diag","click",()=>{ navigator.clipboard?.writeText(JSON.stringify({app:"Heltava",version:VERSION,channel:settings.updateChannel,theme:settings.theme,tabs:tabs.tabs.length,userAgent:navigator.userAgent},null,2)); alert("Diagnostics copied to clipboard."); });
}
function aboutPage(el) {
  el.innerHTML = `<div class="page-inner">${LOGO_SVG(44)}<h1 style="margin-top:10px">Heltava Browser</h1><p>Version <strong>${VERSION}</strong> · Channel: ${esc(settings.updateChannel)} · Platform target: Windows 64-bit (Linux/macOS planned)</p>
  <div class="notice"><strong>Gecko status — honest version:</strong> Heltava is designed as a fork of Mozilla's mozilla-central (Gecko). <strong>That integration has not started in code yet</strong>: 0.1 Alpha is the interface/architecture prototype (this window), built with the same HTML/CSS/JS technology as Firefox's own UI so it ports into the fork. This build does <u>not</u> contain Gecko, and no independently-developed rendering engine is claimed. Plan: <code>docs/GECKO_INTEGRATION_PLAN.md</code>.</div>
  <h2>Updates</h2><p><button id="upd">Check for updates</button> <span id="upd-r" class="muted"></span></p>
  <p class="small muted">Updates use semantic versioning (0.1.0 Alpha → 1.0.0 Stable), channels Stable/Beta/Nightly, and must be cryptographically signed before installation. Unsigned manifests are rejected by design.</p>
  <h2>Licences</h2><p class="small muted">Heltava original code: MIT (see LICENSE). Future Gecko/Firefox-derived components: MPL-2.0. No Firefox or Mozilla branding is used.</p></div>`;
  el.querySelector("#upd").onclick = async () => { const r = await new Updater(VERSION, settings.updateChannel).checkForUpdates(); el.querySelector("#upd-r").textContent = r.message; };
}

/* ---------------- account ---------------- */
function accountPage(el, mode) {
  const acctClient = accountClient();
  const user = store.get("account.profile", null) || mockAuth.current();
  if (user) { el.innerHTML = `<div class="page-inner"><h1>Account Dashboard</h1><div class="notice warn small">${esc(mockAuth.notice)}</div>
    <div class="card"><div class="card-head"><div class="ext-ico" style="font-size:22px">${esc(user.username[0].toUpperCase())}</div><div><strong style="font-size:17px">${esc(user.username)}</strong><div class="muted">${esc(user.email)}</div><div class="small muted">Profile picture, account settings — <span class="tag">Prototype</span></div></div></div>
    <h3>Account-required features</h3>${ACCOUNT_REQUIRED_FEATURES.map(f=>`<div class="row"><span>${f}</span><span class="tag">Requires server — not available in 0.1</span></div>`).join("")}
    <h3>Heltava Sync <span class="tag">End-to-end encrypted</span></h3>
    ${acctClient ? `<p class="small muted">Collections are encrypted on this device (AES-GCM, key derived from your password) — the server stores only ciphertext. <span id="sync-state">${syncKey ? "Unlocked for this session." : "Locked — sync will ask for your password."}</span></p>
    <p><button id="sync-bm">Sync bookmarks now</button> <button id="sync-set">Sync settings now</button> <span id="sync-r" class="small"></span></p>`
    : `<p class="small muted">Sync requires signing in against a Heltava Account server (set one in Settings → Advanced). The local mock cannot sync.</p>`}
    <p style="margin-top:14px"><button id="acc-settings">Account settings <span class="tag">Placeholder</span></button> <button id="acc-out">Sign out</button></p></div></div>`;
    el.querySelector("#acc-out").onclick = async () => { if (acctClient) { await acctClient.logout(); store.set("account.profile", null); syncKey = null; } else mockAuth.signOut(); renderContent(); renderNavButtons(); };
    el.querySelector("#acc-settings").onclick = () => alert(acctClient ? "Account settings live on the account server — a management UI is not built yet." : "Account settings are a placeholder in the mock — there is no account server configured.");
    const runSync = async collection => {
      const out = el.querySelector("#sync-r");
      if (!syncKey) { const pw = prompt("Enter your Heltava Account password to unlock sync. It is used only on this device to derive the encryption key."); if (!pw) return; syncKey = await deriveSyncKey(pw, user.username); }
      const engine = new SyncEngine({ get: c => acctClient.syncGet(c), put: (c, b, v) => acctClient.syncPut(c, b, v) }, syncKey);
      const meta = store.get("sync.meta", {}); const mine = meta[collection] || { updatedAt: 0 };
      out.textContent = "Syncing " + collection + "…";
      try {
        const localData = collection === "bookmarks" ? bookmarks : settings;
        const result = await engine.sync(collection, localData, mine.updatedAt || 0);
        if (result.action === "pulled") {
          if (collection === "bookmarks" && Array.isArray(result.data)) { bookmarks = result.data; store.set("bookmarks", bookmarks); renderBookmarksBar(); }
          if (collection === "settings" && result.data) { settings = mergeSettings(result.data); applySettings(); }
          meta[collection] = { updatedAt: result.updatedAt || Date.now(), version: result.version };
          out.textContent = `↓ Pulled ${collection} from your account (v${result.version}).`;
        } else if (result.action === "pushed") { meta[collection] = { updatedAt: Date.now(), version: result.version }; out.textContent = `↑ Pushed encrypted ${collection} (v${result.version}).`; }
        else out.textContent = "Sync conflict — remote changed since your last sync. Pull first by clearing local changes, or re-sync after reviewing.";
        store.set("sync.meta", meta);
      } catch (err) { out.textContent = "Sync failed: " + err.message; }
    };
    el.querySelector("#sync-bm")?.addEventListener("click", () => runSync("bookmarks"));
    el.querySelector("#sync-set")?.addEventListener("click", () => runSync("settings"));
    return; }
  if (mode === "welcome") { el.innerHTML = `<div class="page-inner" style="text-align:center;padding-top:36px">${LOGO_SVG(52)}<h1 style="margin-top:12px">Welcome to Heltava</h1><p>Your browser. Your experience.</p>
    <div class="notice warn small" style="text-align:left;max-width:520px;margin:16px auto">${esc(mockAuth.notice)}</div>
    <p><button class="primary" id="w-in">Sign in</button> <button id="w-up">Create Heltava Account</button></p><p><button class="ghost" id="w-skip">Continue without an account</button></p>
    <p class="small muted">Browsing never requires an account. Sync, cloud bookmarks/settings and the extension wishlist will — once the account server exists.</p></div>`;
    el.querySelector("#w-in").onclick = () => navigate("heltava://account?mode=signin"); el.querySelector("#w-up").onclick = () => navigate("heltava://account?mode=register"); el.querySelector("#w-skip").onclick = () => navigate(settings.homepage); return; }
  const reg = mode === "register";
  el.innerHTML = `<div class="page-inner"><form class="form" id="auth-form"><h1>${reg?"Create Heltava Account":"Sign in"}</h1><div class="notice warn small">${esc(mockAuth.notice)}</div>
  ${reg?`<label>Email address</label><input type="email" name="email" required autocomplete="email"><label>Username</label><input type="text" name="username" required autocomplete="username">`:`<label>Email or username</label><input type="text" name="id" required autocomplete="username">`}
  <label>Password</label><span style="display:flex;gap:6px"><input type="password" name="password" required autocomplete="${reg?"new-password":"current-password"}" style="flex:1"><button type="button" id="pw-toggle">Show</button></span>
  ${reg?`<label class="check"><input type="checkbox" required><span>I agree to the Terms and Conditions and Privacy Policy <span class="tag">Documents: placeholder in 0.1</span></span></label><label>Confirm password</label><input type="password" name="confirm" required>`:`<label class="check"><input type="checkbox" name="remember"><span>Remember me <span class="muted">(prototype: session already persists locally)</span></span></label><p><a href="#" id="forgot">Forgot password</a> <span class="tag">Placeholder — no email server</span></p>`}
  <p id="auth-err" style="color:var(--danger)"></p><button class="primary" type="submit" style="margin-top:10px">${reg?"Create account":"Sign in"}</button>
  <p class="small">${reg?'Already have an account? <a href="#" id="alt">Sign in</a>':'New to Heltava? <a href="#" id="alt">Create account</a>'}</p></form></div>`;
  el.querySelector("#pw-toggle").onclick = e => { const p = el.querySelector("input[name=password]"); p.type = p.type === "password" ? "text" : "password"; e.target.textContent = p.type === "password" ? "Show" : "Hide"; };
  el.querySelector("#alt").onclick = e => { e.preventDefault(); navigate(reg ? "heltava://account?mode=signin" : "heltava://account?mode=register"); };
  el.querySelector("#forgot")?.addEventListener("click", e => { e.preventDefault(); alert("Password reset is a placeholder in 0.1: no account server or email exists yet."); });
  el.querySelector("#auth-form").onsubmit = async e => { e.preventDefault(); const d = new FormData(e.target);
    try { if (acctClient) { if (reg) { if (d.get("password") !== d.get("confirm")) throw new Error("Passwords do not match."); await acctClient.register(d.get("email"), d.get("username"), d.get("password")); const s = await acctClient.login(d.get("email"), d.get("password")); store.set("account.profile", { username: s.username, email: s.email }); syncKey = await deriveSyncKey(d.get("password"), s.username); } else { const s = await acctClient.login(d.get("id"), d.get("password")); store.set("account.profile", { username: s.username, email: s.email }); syncKey = await deriveSyncKey(d.get("password"), s.username); } }
      else if (reg) { if (d.get("password") !== d.get("confirm")) throw new Error("Passwords do not match."); await mockAuth.register({ email: d.get("email"), username: d.get("username"), password: d.get("password") }); } else await mockAuth.signIn(d.get("id"), d.get("password")); renderContent(); }
    catch (err) { el.querySelector("#auth-err").textContent = err.message; } };
}

/* ---------------- extensions & store ---------------- */
function extensionsPage(el) {
  const installed = store.get("extensions.installed", INSTALLED_SEED);
  el.innerHTML = `<div class="page-inner"><h1>Extension Manager</h1>
  <div class="notice small"><strong>🎨 .helx customization is LIVE:</strong> packages with a <code>customization</code> block (theme colours, layout, toolbar buttons, home shortcuts, sanitized CSS) restyle this browser while enabled — toggle one off and everything reverts. Extension JavaScript still never executes. Format: <code>.helx</code> (ZIP + manifest.json — see docs/EXTENSION_FORMAT.md).</div>
  <p><label><strong>Install .helx package:</strong> <input type="file" id="helx-file" accept=".helx,application/zip"></label> <a href="extensions/samples/sample.helx" download>Download sample.helx</a> · <a href="extensions/samples/midnight-neon.helx" download>Download Midnight Neon theme pack</a> <span id="helx-r" class="small"></span></p>
  <p><a href="heltava://store" id="to-store">Open Extension Store →</a> &nbsp;<label class="check" style="display:inline-flex"><input type="checkbox" id="dev" ${settings.developerMode?"checked":""}> Developer mode</label></p>
  <div id="ext-list">${installed.map(x=>`<div class="card"><div class="card-head"><div class="ext-ico">${EXT_ICONS[x.id]||"🧩"}</div><div style="flex:1"><strong>${esc(x.name)}</strong> <span class="tag">v${esc(x.version)}</span> <span class="tag">${esc(x.developer)}</span><div class="muted small">${esc(x.desc)}</div><div class="small">Permissions: ${x.permissions.map(p=>`<span class="tag">${esc(p)}</span>`).join(" ") || '<span class="tag">none</span>'}</div>${x.customization?`<div class="small" style="margin-top:4px">🎨 <strong>Customizes:</strong> ${customizationSummary(x.customization).map(esc).join(" · ") || "browser UI"}</div>`:""}</div><span class="switch"><input type="checkbox" data-en="${x.id}" ${x.enabled?"checked":""}><i></i></span></div><div style="margin-top:8px"><button data-un="${x.id}">Uninstall</button> <button disabled title="Extension JavaScript never executes in this build">Extension settings (runtime pending)</button></div></div>`).join("") || '<p class="muted">No extensions installed.</p>'}</div>
  <div id="dev-area">${settings.developerMode?`<h2>Developer mode — .helx manifest validator</h2><textarea id="mani" rows="7" style="width:100%">${esc(JSON.stringify(SAMPLE_MANIFEST,null,2))}</textarea><p><button id="val">Validate manifest</button> <button id="dev-install">Install from manifest (developer)</button> <button id="load-theme">Load theme-pack sample</button> <span id="val-r"></span></p><p class="small muted">Developer installs add a registry entry. Code never runs; a customization block applies while the extension is enabled. New extensions start disabled.</p>`:''}</div></div>`;
  el.querySelector("#helx-file")?.addEventListener("change", async e => { const out = el.querySelector("#helx-r"); const file = e.target.files[0]; if (!file) return;
    try { const { extension, customization, fileList } = await parseHelx(await file.arrayBuffer());
      const changes = customizationSummary(customization);
      if (!confirm(`Install "${extension.name}" v${extension.version} by ${extension.developer}?\n\nFiles: ${fileList.join(", ")}\nRequested permissions:\n${extension.permissions.join(", ") || "(none)"}\n${changes.length ? `\nThis package will customize your browser (applied while enabled):\n• ${changes.join("\n• ")}\n` : ""}\nExtension code will NOT run. Add to the registry (disabled — enable it to apply customization)?`)) return;
      const list = store.get("extensions.installed", INSTALLED_SEED).filter(x => x.id !== extension.id); list.push({ ...extension, fromPackage: file.name }); store.set("extensions.installed", list); renderContent();
    } catch (err) { out.textContent = "✗ " + err.message; out.style.color = "var(--danger)"; } });
  el.querySelector("#to-store").onclick = e => { e.preventDefault(); navigate("heltava://store"); };
  el.querySelector("#dev").onchange = e => { patch({developerMode:e.target.checked}); renderContent(); };
  el.querySelectorAll("[data-en]").forEach(c => c.onchange = () => { const l = store.get("extensions.installed", INSTALLED_SEED); l.find(x=>x.id===c.dataset.en).enabled = c.checked; store.set("extensions.installed", l); applySettings(); });
  el.querySelectorAll("[data-un]").forEach(b => b.onclick = () => { store.set("extensions.installed", store.get("extensions.installed", INSTALLED_SEED).filter(x=>x.id!==b.dataset.un)); applySettings(); renderContent(); });
  el.querySelector("#load-theme")?.addEventListener("click", () => { el.querySelector("#mani").value = JSON.stringify(SAMPLE_THEME_MANIFEST, null, 2); el.querySelector("#val-r").textContent = "Theme-pack sample loaded — Validate, then Install, then enable it."; });
  el.querySelector("#val")?.addEventListener("click", () => { try { const r = validateHelxManifest(JSON.parse(el.querySelector("#mani").value)); el.querySelector("#val-r").textContent = r.valid ? "✓ Valid .helx manifest" : "✗ " + r.errors.join("; "); el.querySelector("#val-r").style.color = r.valid ? "var(--ok)" : "var(--danger)"; } catch { el.querySelector("#val-r").textContent = "✗ Invalid JSON"; } });
  el.querySelector("#dev-install")?.addEventListener("click", () => { const out = el.querySelector("#val-r");
    try { const ext = manifestToExtension(JSON.parse(el.querySelector("#mani").value));
      const changes = customizationSummary(ext.customization);
      if (!confirm(`Install "${ext.name}"?\n\nRequested permissions:\n${ext.permissions.join(", ") || "(none)"}\n${changes.length ? `\nCustomizes (while enabled):\n• ${changes.join("\n• ")}\n` : ""}\nExtension code will NOT run. Add it to the registry (disabled)?`)) return;
      const list = store.get("extensions.installed", INSTALLED_SEED).filter(x => x.id !== ext.id); list.push(ext); store.set("extensions.installed", list); renderContent();
    } catch (err) { out.textContent = "✗ " + err.message; out.style.color = "var(--danger)"; } });
}
function storePage(el) {
  let cat = "All", term = "";
  const draw = () => { const list = CATALOG.filter(x => (cat==="All"||x.category===cat) && (x.name+x.desc+x.developer).toLowerCase().includes(term.toLowerCase()));
    el.querySelector("#store-list").innerHTML = list.map(x=>`<div class="card"><div class="card-head"><div class="ext-ico">${EXT_ICONS[x.id]||"🧩"}</div><div style="flex:1"><strong>${esc(x.name)}</strong> <span class="tag">v${esc(x.version)}</span> <span class="tag">★ ${x.rating}</span><div class="muted small">by ${esc(x.developer)} · ${esc(x.category)} · Updated ${x.updated}</div><div>${esc(x.desc)}</div><div class="small">Permissions: ${x.permissions.map(p=>`<span class="tag">${esc(p)}</span>`).join(" ") || '<span class="tag">none</span>'} ${x.customization?'<span class="tag">🎨 Theme/UI pack — install the .helx via Extension Manager</span>':""}</div></div></div><p><button disabled title="Extensions cannot be installed until the extension runtime exists">Install</button> <span class="small muted">Not installable yet — the extension runtime does not exist in 0.1. Catalog will be served from a public GitHub repository (see docs).</span></p></div>`).join("") || '<p class="muted">No extensions match.</p>'; };
  el.innerHTML = `<div class="page-inner"><h1>Heltava Extension Store</h1><p class="muted">Native format: <code>.helx</code> · Distribution (planned): public GitHub repository catalog.</p>
  <form id="store-search" class="big-search" style="margin:12px 0"><input type="text" placeholder="Search extensions" aria-label="Search extensions"><button>Search</button></form>
  <div class="catbar">${EXT_CATS.map(c=>`<button data-c="${c}">${c}</button>`).join("")}</div>
  <h2>Recommended · Popular · Recently updated</h2><div id="store-list"></div></div>`;
  el.querySelector("#store-search").onsubmit = e => { e.preventDefault(); term = e.target.querySelector("input").value; draw(); };
  el.querySelectorAll(".catbar button").forEach(b => b.onclick = () => { cat = b.dataset.c; el.querySelectorAll(".catbar button").forEach(x=>x.classList.toggle("on",x===b)); draw(); });
  el.querySelector('.catbar button').classList.add("on"); draw();
}

/* ---------------- downloads ---------------- */
function downloadsPage(el) { el.innerHTML = `<div class="page-inner"><h1>Downloads</h1><div class="notice small">0.1 Alpha simulates transfers so pause/resume/cancel logic is real and testable. Production downloads go through Gecko and save actual files.</div><p><button id="dl-demo" class="primary">Start simulated download</button></p><div id="dl-list"></div></div>`;
  el.querySelector("#dl-demo").onclick = () => downloads.start("heltava-sample-file-" + (downloads.seq+1) + ".zip", 18 + Math.random()*40); renderDownloads(); }
function dlRows() { return downloads.items.map(d=>`<div class="card"><strong>${esc(d.name)}</strong> <span class="tag">${d.status}</span><div class="progress" style="margin:8px 0"><i style="width:${Math.round(d.received/d.size*100)}%"></i></div><div class="small muted">${fmtBytes(d.received)} / ${fmtBytes(d.size)} (${Math.round(d.received/d.size*100)}%)</div><div style="margin-top:6px">${d.status==="running"?`<button data-p="${d.id}">Pause</button>`:''}${d.status==="paused"?`<button data-r="${d.id}">Resume</button>`:''}${["running","paused"].includes(d.status)?`<button data-c="${d.id}">Cancel</button>`:''}${d.status==="complete"?`<button disabled title="Simulated file — nothing was written to disk">Open file (simulated)</button> <button disabled>Show in folder (simulated)</button>`:''} <button data-x="${d.id}">Remove from list</button></div></div>`).join("") || '<p class="muted">No downloads yet.</p>'; }
function renderDownloads() { const l = $("#dl-list"); if (l) l.innerHTML = dlRows(); const p = $("#panel-body"); if (p && p.dataset.kind === "downloads") p.innerHTML = dlRows();
  document.querySelectorAll("[data-p],[data-r],[data-c],[data-x]").forEach(b=>b.onclick=()=>{ const d=downloads.items.find(x=>x.id==+(b.dataset.p||b.dataset.r||b.dataset.c||b.dataset.x)); if(b.dataset.p)downloads.pause(d); else if(b.dataset.r)downloads.resume(d); else if(b.dataset.c)downloads.cancel(d); else downloads.remove(d); }); }

/* ---------------- panels & menus ---------------- */
function closeMenus() { document.querySelectorAll(".menu,.panel").forEach(x=>x.remove()); document.querySelectorAll(".nav-btn.on").forEach(x=>x.classList.remove("on")); }
function togglePanel(kind) {
  const existing = $("#the-panel"); if (existing) { closeMenus(); return; }
  closeMenus();
  const p = document.createElement("div"); p.className = "panel"; p.id = "the-panel";
  if (kind === "downloads") p.innerHTML = `<h3 style="margin-top:0">Downloads</h3><div id="panel-body" data-kind="downloads"></div><p><button id="p-dl">Simulated download</button> <button id="p-dlpage">Open Downloads page</button></p>`;
  if (kind === "account") { const u = mockAuth.current(); p.innerHTML = u ? `<h3 style="margin-top:0">👤 ${esc(u.username)}</h3><p class="muted small">${esc(u.email)}</p><p><button id="p-acc">Account dashboard</button> <button id="p-out">Sign out</button></p>` : `<h3 style="margin-top:0">Heltava Account</h3><p class="muted small">Not signed in. Browsing works without an account.</p><p><button class="primary" id="p-acc">Sign in / Create account</button></p>`; }
  if (kind === "bookmarks") p.innerHTML = `<h3 style="margin-top:0">Bookmarks</h3>${bookmarks.map((b,i)=>`<div class="row"><a href="#" data-b="${i}">${esc(b.title)}</a><button data-del="${i}">Delete</button></div>`).join("")||'<p class="muted">None yet.</p>'}`;
  document.body.appendChild(p);
  p.querySelector("#p-dl")?.addEventListener("click", ()=>downloads.start("heltava-sample.zip", 24));
  p.querySelector("#p-dlpage")?.addEventListener("click", ()=>{ closeMenus(); navigate("heltava://downloads"); });
  p.querySelector("#p-acc")?.addEventListener("click", ()=>{ closeMenus(); navigate("heltava://account"); });
  p.querySelector("#p-out")?.addEventListener("click", ()=>{ mockAuth.signOut(); closeMenus(); });
  p.querySelectorAll("[data-b]").forEach(a=>a.onclick=e=>{e.preventDefault();closeMenus();navigate(bookmarks[+a.dataset.b].url);});
  p.querySelectorAll("[data-del]").forEach(b=>b.onclick=()=>{bookmarks.splice(+b.dataset.del,1);store.set("bookmarks",bookmarks);renderBookmarksBar();closeMenus();});
  renderDownloads();
}
function mainMenu(e) {
  closeMenus(); const m = document.createElement("div"); m.className = "menu"; m.style.right = "8px"; m.style.top = "76px";
  m.innerHTML = `<button data-a="newtab">New Tab <span class="muted">Ctrl+T</span></button><button data-a="priv">New Private Tab <span class="muted">Ctrl+Shift+P</span></button><hr>
  <button data-a="history">History</button><button data-a="downloads">Downloads</button><button data-a="ext">Extensions</button><button data-a="store">Extension Store</button><hr>
  <button data-a="settings">Settings</button><button data-a="account">Heltava Account</button><button data-a="about">About Heltava ${VERSION}</button>`;
  document.body.appendChild(m);
  m.onclick = ev => { const a = ev.target.dataset.a; closeMenus();
    ({ newtab:()=>tabs.add(settings.newTabPage), priv:newPrivateTab, history:()=>navigate("heltava://history"), downloads:()=>navigate("heltava://downloads"), ext:()=>navigate("heltava://extensions"), store:()=>navigate("heltava://store"), settings:()=>navigate("heltava://settings"), account:()=>navigate("heltava://account"), about:()=>navigate("heltava://about") }[a]||(()=>{}))(); };
}
function newPrivateTab() { const t = tabs.add(settings.newTabPage); t.private = true; t.title = "Private Tab"; tabs.emit(); }

/* ---------------- omnibox suggestions ---------------- */
function showSuggestions(term) {
  const box = $("#suggestions"); if (!term) { box.innerHTML=""; return; }
  const fromHist = historyLog.filter(h => (h.title+h.url).toLowerCase().includes(term.toLowerCase())).slice(0,4);
  const fromBm = bookmarks.filter(b => (b.title+b.url).toLowerCase().includes(term.toLowerCase())).slice(0,3);
  const sug = [...new Set([term+" — Search "+((PROVIDERS[settings.searchProvider]||{}).name||"Heltava Engine"), ...fromHist.map(h=>h.url), ...fromBm.map(b=>b.url), term+" tutorial", term+" news"])].slice(0,8);
  box.innerHTML = sug.map((s,i)=>`<div class="sug ${i===0?"sel":""}" data-v="${esc(i===0?term:s)}"><span class="muted">${i===0?"⌕":fromBm.some(b=>b.url===s)?"☆":"↺"}</span><span>${esc(s)}</span></div>`).join("");
  box.querySelectorAll(".sug").forEach(sg => sg.onclick = () => { $("#omnibox").value = sg.dataset.v; box.innerHTML=""; navigate(sg.dataset.v); });
}

/* ---------------- chrome wiring ---------------- */
tabs.on(() => { store.set("session", { tabs: tabs.tabs.filter(t => !t.private).map(t => ({ url: t.url, title: t.title, pinned: t.pinned, color: t.color, group: t.group })), active: Math.max(0, tabs.tabs.findIndex(t => t.id === tabs.activeId)) }); });
tabs.on(renderAll);
function boot() {
  document.body.innerHTML = `
  <div id="tabbar"><div id="tabs" role="tablist"></div><button id="newtab-btn" class="nav-btn" title="New Tab (Ctrl+T)" aria-label="New tab">＋</button></div>
  <div id="navbar">
    <button class="nav-btn" id="back-btn" title="Back (Alt+←)" aria-label="Back">←</button>
    <button class="nav-btn" id="fwd-btn" title="Forward (Alt+→)" aria-label="Forward">→</button>
    <button class="nav-btn" id="reload-btn" title="Reload" aria-label="Reload">⟳</button>
    <button class="nav-btn" id="home-btn" title="Home" aria-label="Home">⌂</button>
    <button class="nav-btn" id="reader-btn" title="Reader view" aria-label="Reader view">▤</button>
    <div id="omnibox-wrap"><button class="nav-btn" id="site-info" title="Site information and permissions" aria-label="Site information">🔒</button><input type="text" id="omnibox" placeholder="Search or type a URL" aria-label="Address and search bar" autocomplete="off">
      <button class="nav-btn" id="bookmark-star" title="Bookmark this page (Ctrl+D)" aria-label="Bookmark">☆</button>
      <button class="nav-btn" id="reload-in-omni" title="Reload" aria-label="Reload">⟳</button>
      <div id="suggestions"></div></div>
    <span id="nav-optional" style="display:flex;gap:4px"></span>
    <button class="nav-btn" id="menu-btn" title="Menu" aria-label="Main menu">☰</button>
  </div>
  <div id="bookmarksbar"></div>
  <main id="content"></main>
  <div id="findbar" hidden style="position:fixed;top:78px;right:10px;z-index:120;background:var(--surface2);border:1px solid var(--border);padding:6px;display:flex;gap:6px;align-items:center"><input type="text" id="find-input" placeholder="Find in page" aria-label="Find in page"><button id="find-prev" title="Previous (Shift+Enter)">↑</button><button id="find-next" title="Next (Enter)">↓</button><button id="find-close" title="Close (Esc)">×</button><span id="find-hint" class="small muted"></span></div>
  <footer id="statusbar"><span>${LOGO_SVG(14)}</span><span>Heltava ${VERSION} · Gecko: <strong>not yet integrated</strong> (prototype shell)</span><span id="status-url" style="flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></span><span id="status-acct"></span></footer>`;
  const savedSession = settings.restoreSession ? store.get("session", null) : null;
  if (savedSession?.tabs?.length) {
    savedSession.tabs.forEach((s, i) => { const tab = tabs.add(s.url, { activate: false, title: s.title }); tab.pinned = !!s.pinned; tab.color = s.color || null; tab.group = s.group || null; tab.history = [s.url]; });
    tabs.sortPinned(); tabs.activate(tabs.tabs[Math.min(savedSession.active || 0, tabs.tabs.length - 1)].id);
  } else tabs.add(settings.homepage);
  applySettings(); renderAll();
  const acct = mockAuth.current(); $("#status-acct").textContent = acct ? "👤 " + acct.username : "Not signed in";
  $("#newtab-btn").onclick = () => tabs.add(settings.newTabPage);
  $("#back-btn").onclick = () => { tabs.active.back(); renderAll(); };
  $("#fwd-btn").onclick = () => { tabs.active.forward(); renderAll(); };
  const reload = () => renderContent(); $("#reload-btn").onclick = reload; $("#reload-in-omni").onclick = reload;
  $("#home-btn").onclick = () => navigate(settings.homepage);
  $("#reader-btn").onclick = () => { const tab = tabs.active; if (!tab || tab.url.startsWith("heltava://")) { alert("Reader view works on web pages."); return; }
    if (settings.useDevProxy) { $("#content").innerHTML = `<iframe id="page-frame" src="/proxy?url=${encodeURIComponent(tab.url)}&reader=1" title="Reader view"></iframe>`; }
    else alert("Reader view needs the dev browsing proxy (Settings → Advanced)."); };
  $("#site-info").onclick = () => {
    closeMenus(); const tab = tabs.active; if (!tab) return;
    let origin = "Heltava internal page", secure = true, host = null;
    try { const u = new URL(tab.url); host = u.origin; origin = u.origin; secure = u.protocol === "https:" || u.protocol === "heltava:"; } catch {}
    const all = store.get("permissions", {}); const perms = all[host] || { cookies: "allow", popups: "block", notifications: "ask", javascript: "allow" };
    const p = document.createElement("div"); p.className = "panel"; p.id = "the-panel";
    p.innerHTML = `<h3 style="margin-top:0">${secure ? "🔒" : "⚠"} ${esc(origin)}</h3>
    ${host ? `<p class="small muted">Connection: ${secure ? "secure (https)" : "not encrypted (http)"} — as reported by the URL; full TLS details come with Gecko.</p>
    ${[["cookies","Cookies"],["popups","Pop-ups"],["notifications","Notifications"],["javascript","JavaScript"]].map(([k,n]) => `<div class="row"><label>${n}</label><select data-perm="${k}">${["allow","block","ask"].filter(v => k !== "cookies" && k !== "javascript" || v !== "ask").map(v => `<option value="${v}" ${perms[k]===v?"selected":""}>${v}</option>`).join("")}</select></div>`).join("")}
    <div class="notice warn small">Preferences are stored per-site now; <strong>enforcement</strong> (actually blocking cookies/pop-ups/scripts) arrives with the Gecko permissions system — this iframe prototype cannot enforce them on external pages.</div>`
    : '<p class="small muted">Permissions apply to websites. This is a Heltava internal page.</p>'}`;
    document.body.appendChild(p);
    p.querySelectorAll("[data-perm]").forEach(sel => sel.onchange = () => { perms[sel.dataset.perm] = sel.value; all[host] = perms; store.set("permissions", all); });
  };
  $("#menu-btn").onclick = mainMenu;
  $("#bookmark-star").onclick = () => { const t = tabs.active; const i = bookmarks.findIndex(b=>b.url===t.url); if (i>=0) bookmarks.splice(i,1); else bookmarks.push({title:t.title,url:t.url}); store.set("bookmarks",bookmarks); renderBookmarksBar(); updateOmnibox(); };
  const omni = $("#omnibox");
  omni.addEventListener("keydown", e => { if (e.key === "Enter") { $("#suggestions").innerHTML=""; navigate(omni.value); omni.blur(); } if (e.key === "Escape") $("#suggestions").innerHTML=""; });
  omni.addEventListener("input", () => showSuggestions(omni.value.trim()));
  omni.addEventListener("focus", () => omni.select());
  document.addEventListener("click", e => { if (!e.target.closest(".menu,.panel,#menu-btn,.nav-btn")) closeMenus(); });
  const findbar = $("#findbar"), findInput = $("#find-input");
  const doFind = backwards => { const q = findInput.value; if (!q) return; let found = false;
    const frame = document.querySelector("#page-frame");
    try { if (frame?.contentWindow?.document?.body?.innerText?.toLowerCase().includes(q.toLowerCase())) found = frame.contentWindow.find(q, false, backwards, true); } catch {}
    if (!found) found = window.find(q, false, backwards, true); $("#find-hint").textContent = found ? "" : "Not found"; if (!found && tabs.active && !tabs.active.url.startsWith("heltava://")) $("#find-hint").textContent = "Not found on this page."; };
  $("#find-next").onclick = () => doFind(false); $("#find-prev").onclick = () => doFind(true);
  $("#find-close").onclick = () => { findbar.hidden = true; };
  findInput.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); doFind(e.shiftKey); } if (e.key === "Escape") findbar.hidden = true; });
  document.addEventListener("keydown", e => {
    if ((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==="f") { e.preventDefault(); findbar.hidden = false; findInput.focus(); findInput.select(); }
    else if ((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==="t") { e.preventDefault(); tabs.add(settings.newTabPage); }
    else if ((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==="w") { e.preventDefault(); tabs.close(tabs.activeId); }
    else if ((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==="l") { e.preventDefault(); omni.focus(); }
    else if ((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==="d") { e.preventDefault(); $("#bookmark-star").click(); }
    else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase()==="p") { e.preventDefault(); newPrivateTab(); }
    else if (e.altKey && e.key==="ArrowLeft") tabs.active.back(), renderAll();
    else if (e.altKey && e.key==="ArrowRight") tabs.active.forward(), renderAll();
  });
  matchMedia("(prefers-color-scheme: light)").addEventListener?.("change", () => { if (settings.theme==="system") applySettings(); });
  if (!settings.setupComplete) {
    const draft = structuredClone(settings);
    runSetup({ draft,
      applyDraft: () => { settings = { ...settings, ...draft, toolbar: { ...draft.toolbar } }; applySettings(); },
      saveDraft: () => { store.saveSettings({ ...settings, ...draft }); },
      onFinish: () => { settings = { ...draft, setupComplete: true }; store.saveSettings(settings); applySettings(); renderAll(); },
      onExit: () => { applySettings(); renderAll(); }, // defaults kept; setup not marked complete, offered again next launch / in Settings
    });
  }
}
document.addEventListener("DOMContentLoaded", boot);
