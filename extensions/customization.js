// .helx customization spec — DECLARATIVE ultra-customization for the browser UI.
// A .helx package may restyle and rearrange the shell (theme tokens, layout,
// toolbar buttons, home shortcuts, hero text, sanitized custom CSS) WITHOUT
// executing any code. Extension JavaScript still never runs; customization is
// data the browser applies itself, so it can be validated, previewed in the
// consent dialog, and removed cleanly by disabling/uninstalling the package.
// Pure module (no DOM) so it is unit-testable; the shell applies the result.

export const THEME_TOKENS = {
  accent: "--accent", bg: "--bg", surface: "--surface", surface2: "--surface2",
  surface3: "--surface3", border: "--border", borderSoft: "--border-soft",
  text: "--text", muted: "--muted", hover: "--hover", active: "--active",
  input: "--input", danger: "--danger", ok: "--ok",
};
const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const SAFE_URL = /^(https?:\/\/|heltava:\/\/)[^\s]+$/;
const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const CSS_FILE = /^[A-Za-z0-9][A-Za-z0-9._-]*\.css$/; // bare filename, no paths
const FONTS = ["system", "serif", "mono"];
export const MAX_TOOLBAR_BUTTONS = 8;
export const MAX_HOME_SHORTCUTS = 12;
export const MAX_CSS_BYTES = 65536;

const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
const chars = s => [...String(s)].length;

export function validateCustomization(m) {
  const errors = [];
  const c = m?.customization;
  if (c === undefined) return errors;
  if (!isObj(c)) return ["customization must be an object"];
  for (const k of Object.keys(c)) if (!["theme", "ui", "css"].includes(k)) errors.push(`Unknown customization key: ${k}`);
  if (c.theme !== undefined) {
    if (!isObj(c.theme)) errors.push("customization.theme must be an object");
    else for (const [k, v] of Object.entries(c.theme)) {
      if (k in THEME_TOKENS) { if (typeof v !== "string" || !HEX.test(v)) errors.push(`theme.${k} must be a hex colour (#rgb or #rrggbb)`); }
      else if (k === "radius") { if (!Number.isInteger(v) || v < 0 || v > 16) errors.push("theme.radius must be an integer 0-16"); }
      else if (k === "tabWidth") { if (!Number.isInteger(v) || v < 90 || v > 320) errors.push("theme.tabWidth must be an integer 90-320"); }
      else if (k === "fontSize") { if (!Number.isInteger(v) || v < 11 || v > 20) errors.push("theme.fontSize must be an integer 11-20"); }
      else if (k === "fontFamily") { if (!FONTS.includes(v)) errors.push("theme.fontFamily must be system|serif|mono"); }
      else if (k === "compact") { if (typeof v !== "boolean") errors.push("theme.compact must be a boolean"); }
      else if (k === "tabPosition") { if (!["top", "bottom"].includes(v)) errors.push("theme.tabPosition must be top|bottom"); }
      else errors.push(`Unknown theme key: ${k}`);
    }
  }
  if (c.ui !== undefined) {
    if (!isObj(c.ui)) errors.push("customization.ui must be an object");
    else {
      for (const k of Object.keys(c.ui)) if (!["toolbarButtons", "homeShortcuts", "hero"].includes(k)) errors.push(`Unknown ui key: ${k}`);
      const btns = c.ui.toolbarButtons ?? [];
      if (!Array.isArray(btns) || btns.length > MAX_TOOLBAR_BUTTONS) errors.push(`ui.toolbarButtons must be an array of at most ${MAX_TOOLBAR_BUTTONS}`);
      else for (const b of btns) {
        if (!isObj(b) || !SLUG.test(b.id || "")) errors.push("toolbar button id must be a slug (a-z, 0-9, -)");
        else if (typeof b.label !== "string" || !b.label || chars(b.label) > 24) errors.push(`toolbar button ${b.id}: label must be 1-24 characters`);
        else if (typeof b.icon !== "string" || chars(b.icon) < 1 || chars(b.icon) > 4) errors.push(`toolbar button ${b.id}: icon must be 1-4 characters (emoji ok)`);
        else if (typeof b.url !== "string" || !SAFE_URL.test(b.url)) errors.push(`toolbar button ${b.id}: url must be http(s):// or heltava://`);
      }
      const scs = c.ui.homeShortcuts ?? [];
      if (!Array.isArray(scs) || scs.length > MAX_HOME_SHORTCUTS) errors.push(`ui.homeShortcuts must be an array of at most ${MAX_HOME_SHORTCUTS}`);
      else for (const s of scs) {
        if (!isObj(s) || typeof s.title !== "string" || !s.title || chars(s.title) > 40) errors.push("home shortcut title must be 1-40 characters");
        else if (typeof s.url !== "string" || !SAFE_URL.test(s.url)) errors.push(`home shortcut "${s.title}": url must be http(s):// or heltava://`);
        else if (s.icon !== undefined && (typeof s.icon !== "string" || chars(s.icon) > 4)) errors.push(`home shortcut "${s.title}": icon must be at most 4 characters`);
      }
      const hero = c.ui.hero;
      if (hero !== undefined) {
        if (!isObj(hero)) errors.push("ui.hero must be an object");
        else {
          if (hero.title !== undefined && (typeof hero.title !== "string" || chars(hero.title) > 40)) errors.push("ui.hero.title must be at most 40 characters");
          if (hero.tagline !== undefined && (typeof hero.tagline !== "string" || chars(hero.tagline) > 90)) errors.push("ui.hero.tagline must be at most 90 characters");
        }
      }
    }
  }
  if (c.css !== undefined && (typeof c.css !== "string" || !CSS_FILE.test(c.css))) errors.push("customization.css must be a bare .css filename inside the package");
  return errors;
}

// Returns the normalized, safe-to-apply customization (or null when absent).
// Assumes validation passed; still only picks allowlisted fields.
export function normalizeCustomization(m) {
  const c = m?.customization;
  if (!isObj(c)) return null;
  const theme = {};
  if (isObj(c.theme)) for (const [k, v] of Object.entries(c.theme)) if (k in THEME_TOKENS || ["radius", "tabWidth", "fontSize", "fontFamily", "compact", "tabPosition"].includes(k)) theme[k] = v;
  const ui = {
    toolbarButtons: Array.isArray(c.ui?.toolbarButtons) ? c.ui.toolbarButtons.map(b => ({ id: b.id, label: b.label, icon: b.icon, url: b.url })) : [],
    homeShortcuts: Array.isArray(c.ui?.homeShortcuts) ? c.ui.homeShortcuts.map(s => ({ title: s.title, url: s.url, icon: s.icon || "🧩" })) : [],
    hero: isObj(c.ui?.hero) ? { title: c.ui.hero.title || "", tagline: c.ui.hero.tagline || "" } : { title: "", tagline: "" },
  };
  return { theme, ui, css: typeof c.css === "string" ? c.css : null };
}

// Custom CSS is the "ultra" escape hatch: it may restyle the whole shell, but
// it can never load remote resources, smuggle scripts, or break out of <style>.
export function sanitizeHelxCss(css = "") {
  let out = String(css).slice(0, MAX_CSS_BYTES);
  out = out.replace(/\/\*[\s\S]*?\*\//g, "");            // comments
  out = out.replace(/@import[^;]+;/gi, "");               // no remote stylesheets
  out = out.replace(/@charset[^;]+;/gi, "");
  out = out.replace(/url\s*\([^)]*\)/gi, "none");         // no remote fonts/images/beacons
  out = out.replace(/[^;{}]*:\s*[^;{}]*(expression\s*\(|javascript:|behavior\s*:|-moz-binding)[^;{}]*/gi, ""); // script-y values
  out = out.replace(/(javascript|expression|behavior|-moz-binding)\s*:[^;}]*/gi, "");
  out = out.replace(/<\/?(style|script)[^>]*>/gi, "");    // no breaking out of the style element
  return out;
}

// Plain-language list of what a package will change — shown in the consent dialog.
export function customizationSummary(cust) {
  if (!cust) return [];
  const lines = [];
  const t = cust.theme || {};
  const colours = Object.keys(t).filter(k => k in THEME_TOKENS).length;
  if (colours) lines.push(`Restyles ${colours} theme colour${colours === 1 ? "" : "s"}`);
  const layout = ["radius", "tabWidth", "fontSize", "fontFamily", "compact", "tabPosition"].filter(k => k in t);
  if (layout.length) lines.push(`Changes layout: ${layout.join(", ")}`);
  const n = cust.ui?.toolbarButtons?.length || 0; if (n) lines.push(`Adds ${n} toolbar button${n === 1 ? "" : "s"}`);
  const s = cust.ui?.homeShortcuts?.length || 0; if (s) lines.push(`Adds ${s} home shortcut${s === 1 ? "" : "s"}`);
  if (cust.ui?.hero?.title || cust.ui?.hero?.tagline) lines.push("Customizes the home page title/tagline");
  if (cust.css) lines.push(`Applies custom CSS from ${cust.css} (sanitized, applies to browser UI)`);
  return lines;
}
