// Heltava Setup — modular first-run wizard. Add a step = add one entry to STEPS.
// Appears only on first launch (settings.setupComplete), restartable from Settings > General.
import { ACCENTS } from "../../core/config.js";
import { LOGO_SVG } from "./icons.js";
import { mockAuth } from "../../accounts/mock-auth.js";
import { store } from "../../core/store.js";
import { parseBookmarksHTML, mergeBookmarks } from "../../core/bookmarks-import.js";

const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export const STEPS = [
  { id: "welcome", label: "Welcome", skippable: false,
    render(el, ctx) { el.innerHTML = `<div style="text-align:center;padding-top:26px">${LOGO_SVG(64)}
      <h1 style="font-size:28px;margin-top:16px">Welcome to Heltava</h1><p style="font-size:16px">Your browser. Your experience.</p>
      <p class="muted">Let's get Heltava ready for you. This will only take a few moments.</p></div>`; },
    footer(ctx) { return { primary: "Get Started", secondary: "Exit Setup", onSecondary: () => ctx.exitSetup() }; } },
  { id: "appearance", label: "Appearance",
    render(el, ctx) { const s = ctx.draft;
      el.innerHTML = `<h1>Appearance</h1><p class="muted">Choose how Heltava looks. You can change this later in Settings.</p>
      ${["dark","light","system"].map(t => `<label class="choice ${s.theme===t?"on":""}"><input type="radio" name="theme" value="${t}" ${s.theme===t?"checked":""}><span><strong>${t[0].toUpperCase()+t.slice(1)}${t==="system"?" (Follow System)":""}</strong><br><span class="muted small">${t==="dark"?"Dark charcoal interface (default)":t==="light"?"Light interface":"Match your operating system"}</span></span></label>`).join("")}
      <h3>Accent colour</h3><div class="swatches">${ACCENTS.map(a=>`<span class="swatch ${s.accent===a?"on":""}" data-accent="${a}" style="background:${a}" tabindex="0" role="button" aria-label="Accent ${a}"></span>`).join("")}</div>
      <div class="mini-preview" aria-label="Interface preview"><div class="mp-tabs"><span class="mp-tab">New Tab</span><span class="mp-tab" style="opacity:.6">Example</span></div><div class="mp-nav"><span>heltava://home</span></div><div style="padding:12px" class="small muted">Live preview — the wizard and this preview update as you choose.</div></div>`;
      el.querySelectorAll("input[name=theme]").forEach(r => r.onchange = () => { s.theme = r.value; ctx.applyDraft(); ctx.rerender(); });
      el.querySelectorAll(".swatch").forEach(w => w.onclick = () => { s.accent = w.dataset.accent; ctx.applyDraft(); ctx.rerender(); }); } },
  { id: "search", label: "Search",
    render(el, ctx) { const s = ctx.draft;
      el.innerHTML = `<h1>Choose your search experience</h1><p><strong>Heltava Engine</strong> focuses on traditional search results — real websites, ranked as results. <strong>No AI-generated answers, no AI summaries, no chatbot.</strong></p>
      <label class="choice ${s.searchProvider==="heltava"?"on":""}"><input type="radio" name="sp" value="heltava" ${s.searchProvider==="heltava"?"checked":""}><span><strong>Heltava Engine</strong> <span class="tag">Recommended</span><br><span class="muted small">Traditional results: All · Images · Videos · News · Maps. <em>Note: the search backend is not connected yet in 0.1 Alpha — a labelled demo index is used.</em></span></span></label>
      ${[["duckduckgo","DuckDuckGo"],["bing","Bing"],["google","Google"]].map(([id,n])=>`<label class="choice ${s.searchProvider===id?"on":""}"><input type="radio" name="sp" value="${id}" ${s.searchProvider===id?"checked":""}><span><strong>${n}</strong><br><span class="muted small">External provider — searches open on ${n}.</span></span></label>`).join("")}
      <p class="muted small">You can change your search provider at any time in Settings → Search.</p>`;
      el.querySelectorAll("input[name=sp]").forEach(r => r.onchange = () => { s.searchProvider = r.value; ctx.rerender(); }); } },
  { id: "account", label: "Account", skippable: true,
    render(el, ctx) {
      const user = mockAuth.current();
      el.innerHTML = `<h1>Your Heltava Account</h1><p class="muted">Sign in to access Heltava's connected features and synchronize your browser preferences. An account is <strong>not</strong> required to browse the web or complete setup.</p>
      <div class="notice warn small">${esc(mockAuth.notice)}</div><div id="acct-area">${user ? `<p>Signed in as <strong>${esc(user.username)}</strong> (${esc(user.email)}).</p>` : `
      <p><button class="primary" id="su-signin">Sign in</button> <button id="su-create">Create an account</button> <button class="ghost" id="su-none">Continue without an account</button></p><div id="su-form"></div>`}</div>`;
      const form = mode => { const f = el.querySelector("#su-form"); if (!f) return;
        f.innerHTML = `<form class="form" id="su-auth"><h3>${mode==="register"?"Create Heltava Account":"Sign in to Heltava"}</h3>
        ${mode==="register"?`<label>Username</label><input type="text" name="username" required autocomplete="username">`:""}
        <label>${mode==="register"?"Email address":"Email or username"}</label><input type="${mode==="register"?"email":"text"}" name="id" required>
        <label>Password</label><input type="password" name="password" required autocomplete="${mode==="register"?"new-password":"current-password"}">
        <p id="su-err" style="color:var(--danger)"></p><button class="primary" type="submit">${mode==="register"?"Create account":"Sign in"}</button></form>`;
        f.querySelector("form").onsubmit = async e => { e.preventDefault(); const d = new FormData(e.target);
          try { if (mode==="register") await mockAuth.register({ email: d.get("id"), username: d.get("username"), password: d.get("password") }); else await mockAuth.signIn(d.get("id"), d.get("password")); ctx.rerender(); }
          catch (err) { f.querySelector("#su-err").textContent = err.message; } }; };
      el.querySelector("#su-signin")?.addEventListener("click", () => form("signin"));
      el.querySelector("#su-create")?.addEventListener("click", () => form("register"));
      el.querySelector("#su-none")?.addEventListener("click", () => ctx.next()); } },
  { id: "import", label: "Import", skippable: true,
    render(el, ctx) { el.innerHTML = `<h1>Bring your browsing data</h1>
      <h3>Bookmarks — supported now</h3>
      <p class="muted small">Import a bookmarks HTML file exported from Firefox, Chrome or Edge (Bookmarks Manager → Export). Heltava reads the file locally — nothing is uploaded.</p>
      <p><input type="file" id="imp-file" accept=".html,.htm,text/html"></p>
      <label class="check"><input type="checkbox" id="imp-consent"> <span>I allow Heltava to read the selected bookmarks file and add its http/https links to my bookmarks.</span></label>
      <p><button id="imp-go" disabled>Import bookmarks</button> <span id="imp-r" class="small"></span></p>
      <h3>Not supported yet</h3>
      <p class="muted small">Browsing history, saved passwords and browser settings import require native browser migration (Gecko importer in the compiled build, or the other browser's profile access). They are <strong>not</strong> offered here rather than faked. Nothing is ever imported without explicit permission.</p>`;
      const fileIn = el.querySelector("#imp-file"), consent = el.querySelector("#imp-consent"), go = el.querySelector("#imp-go"), out = el.querySelector("#imp-r");
      let parsed = null;
      const update = async () => { go.disabled = !(parsed && consent.checked); };
      fileIn.onchange = async () => { parsed = null; if (!fileIn.files[0]) return; try { parsed = parseBookmarksHTML(await fileIn.files[0].text()); out.textContent = `Found ${parsed.length} importable bookmark(s).`; } catch (e) { out.textContent = "Could not read that file."; } update(); };
      consent.onchange = update;
      go.onclick = () => { const { merged, added } = mergeBookmarks(store.get("bookmarks", []), parsed); store.set("bookmarks", merged); out.textContent = `✓ Imported ${added} new bookmark(s) (${parsed.length - added} duplicates skipped).`; go.disabled = true; }; } },
  { id: "toolbar", label: "Toolbar", skippable: true,
    render(el, ctx) { const s = ctx.draft;
      const items = [["home","Home"],["downloads","Downloads"],["bookmarks","Bookmarks"],["extensions","Extensions"],["account","Account"],["history","History"]];
      el.innerHTML = `<h1>Customize your toolbar</h1><p class="muted">Choose which buttons appear next to the address bar.</p>
      ${items.map(([k,n])=>`<label class="choice ${s.toolbar[k]?"on":""}"><input type="checkbox" data-tb="${k}" ${s.toolbar[k]?"checked":""}><span><strong>${n}</strong></span></label>`).join("")}
      <div class="mini-preview"><div class="mp-nav">${items.filter(([k])=>s.toolbar[k]).map(([,n])=>`<b style="font-size:12px;border:1px solid var(--border);padding:4px 8px;background:var(--surface)">${n}</b>`).join("") || '<span class="small muted">No optional buttons selected</span>'}<span>heltava://home</span></div></div>`;
      el.querySelectorAll("[data-tb]").forEach(c => c.onchange = () => { s.toolbar[c.dataset.tb] = c.checked; ctx.rerender(); }); } },
  { id: "privacy", label: "Privacy", skippable: true,
    render(el, ctx) { const s = ctx.draft;
      el.innerHTML = `<h1>Your privacy matters</h1>
      <h3>Tracking protection</h3><p class="muted small">Architecture only in 0.1 Alpha — the blocker ships with the Gecko build. Your preference is saved now and applied then.</p>
      ${[["off","Off","No blocking (not recommended)"],["standard","Standard","Blocks known trackers in private windows (planned)"],["strict","Strict","Stronger blocking; may break some sites (planned)"]].map(([v,n,d])=>`<label class="choice ${s.trackingProtection===v?"on":""}"><input type="radio" name="tp" value="${v}" ${s.trackingProtection===v?"checked":""}><span><strong>${n}</strong> — <span class="muted">${d}</span></span></label>`).join("")}
      <h3>Cookies</h3><select id="ck"><option value="standard" ${s.cookiePolicy==="standard"?"selected":""}>Standard — allow, block third-party trackers (planned)</option><option value="block-third-party" ${s.cookiePolicy==="block-third-party"?"selected":""}>Block third-party cookies (planned)</option><option value="allow-all" ${s.cookiePolicy==="allow-all"?"selected":""}>Allow all cookies</option></select>
      <h3>Also available now</h3><p class="muted small">Private browsing: <strong>Ctrl+Shift+P</strong> / menu → New Private Window (prototype opens a private tab whose history is not saved). Website permissions &amp; pop-up controls arrive with Gecko permissions UI — not claimed as implemented here.</p>`;
      el.querySelectorAll("input[name=tp]").forEach(r => r.onchange = () => { s.trackingProtection = r.value; ctx.rerender(); });
      el.querySelector("#ck").onchange = e => s.cookiePolicy = e.target.value; } },
  { id: "finish", label: "Finish", skippable: false,
    render(el, ctx) { const s = ctx.draft, u = mockAuth.current();
      el.innerHTML = `<div style="text-align:center;padding-top:10px">${LOGO_SVG(52)}<h1 style="margin-top:12px">You're ready for Heltava!</h1><p class="muted">Your browser is configured. Enjoy browsing.</p></div>
      <div class="card" style="max-width:520px;margin:18px auto"><h3 style="margin-top:0">Your choices</h3>
      ${[["Appearance", s.theme === "system" ? "Follow System" : s.theme], ["Accent", s.accent], ["Search engine", s.searchProvider === "heltava" ? "Heltava Engine" : s.searchProvider], ["Toolbar buttons", Object.entries(s.toolbar).filter(([,v])=>v).map(([k])=>k).join(", ") || "none"], ["Tracking protection", s.trackingProtection + " (preference saved; engine ships with Gecko build)"], ["Cookies", s.cookiePolicy], ["Heltava Account", u ? u.username : "Not signed in"]].map(([k,v])=>`<div class="row"><span class="muted">${k}</span><strong>${esc(v)}</strong></div>`).join("")}</div>`;
    },
    footer(ctx) { return { primary: "Launch Heltava", onPrimary: () => ctx.finish() }; } },
];

export function runSetup({ draft, applyDraft, saveDraft, onFinish, onExit }) {
  const root = document.createElement("div"); root.id = "setup"; root.setAttribute("role", "dialog"); root.setAttribute("aria-label", "Heltava Setup");
  root.innerHTML = `<header>${LOGO_SVG(30)}<div><strong>Heltava Setup</strong><div class="small muted">First-time configuration · Heltava 0.1 Alpha</div></div></header>
    <div id="setup-progress">${STEPS.map((s, i) => `<div class="step" data-i="${i}">${i + 1}. ${s.label}</div>`).join("")}</div>
    <div id="setup-body"><div class="inner" id="setup-inner"></div></div>
    <footer><span><button id="su-back">← Back</button> <button id="su-skip" class="ghost">Skip</button></span><span class="small muted" id="su-count"></span><button id="su-next" class="primary">Continue →</button></footer>`;
  document.body.appendChild(root);
  let i = 0;
  const ctx = { draft, applyDraft, next: () => go(i + 1), rerender: () => render(), finish: () => { cleanup(); onFinish(); }, exitSetup: () => { cleanup(); onExit(); } };
  function cleanup() { root.remove(); document.removeEventListener("keydown", keys); }
  function render() {
    root.querySelectorAll(".step").forEach((e, j) => e.className = "step" + (j === i ? " on" : j < i ? " done" : ""));
    STEPS[i].render(root.querySelector("#setup-inner"), ctx);
    const f = STEPS[i].footer ? STEPS[i].footer(ctx) : {};
    const next = root.querySelector("#su-next");
    next.textContent = f.primary || "Continue →";
    root.querySelector("#su-back").style.visibility = i === 0 ? "hidden" : "visible";
    const skip = root.querySelector("#su-skip");
    if (f.secondary) { skip.style.display = ""; skip.textContent = f.secondary; skip.onclick = () => f.onSecondary && f.onSecondary(); }
    else { skip.textContent = "Skip"; skip.onclick = () => go(i + 1); skip.style.display = STEPS[i].skippable === false || i === STEPS.length - 1 ? "none" : ""; }
    root.querySelector("#su-count").textContent = `Step ${i + 1} of ${STEPS.length}`;
    saveDraft(); // settings persist between screens
  }
  function go(n) { if (n >= STEPS.length) return ctx.finish(); i = Math.max(0, n); render(); root.querySelector("#setup-body").scrollTop = 0; }
  root.querySelector("#su-next").onclick = () => { const f = STEPS[i].footer ? STEPS[i].footer(ctx) : {}; if (f.onPrimary) f.onPrimary(); else go(i + 1); };
  root.querySelector("#su-back").onclick = () => go(i - 1);
  function keys(e) { if (e.key === "Enter" && !/TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); root.querySelector("#su-next").click(); } if (e.key === "Escape" && i === 0) ctx.exitSetup(); }
  document.addEventListener("keydown", keys);
  render(); return { close: cleanup };
}
