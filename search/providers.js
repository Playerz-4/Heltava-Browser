// Search-provider interface. A provider must implement: id, name, buildSearchUrl(query, category), getSuggestions(query)
// Heltava Engine: NO AI answers/summaries/chat. Backend is NOT yet connected — demo index only (clearly labelled).
export const CATEGORIES = ["all", "images", "videos", "news", "maps"];
export class HeltavaEngineProvider {
  constructor(backendUrl = null) { this.id = "heltava"; this.name = "Heltava Engine"; this.backendUrl = backendUrl; }
  get backendConnected() { return Boolean(this.backendUrl); }
  buildSearchUrl(q, category = "all") { return `heltava://search?q=${encodeURIComponent(q)}&cat=${category}`; }
  // Real backend (search/backend): returns null when no backend is configured so callers
  // can fall back to the labelled demo index. Never fabricates results.
  async fetchResults(q, category = "all") {
    if (!this.backendUrl) return null;
    const res = await fetch(`${this.backendUrl.replace(/\/$/, "")}/v1/search?q=${encodeURIComponent(q)}&cat=${category}`);
    if (!res.ok) throw new Error("Heltava Engine backend error: " + res.status);
    return res.json();
  }
  async fetchSuggestions(q) {
    if (!this.backendUrl) return [];
    try { const res = await fetch(`${this.backendUrl.replace(/\/$/, "")}/v1/suggest?q=${encodeURIComponent(q)}`); return res.ok ? (await res.json()).suggestions : []; } catch { return []; }
  }
}
export class ExternalProvider {
  constructor(id, name, template) { this.id = id; this.name = name; this.template = template; }
  buildSearchUrl(q) { return this.template.replace("{q}", encodeURIComponent(q)); }
  async fetchSuggestions() { return []; }
}
export const PROVIDERS = {
  heltava: new HeltavaEngineProvider(),
  duckduckgo: new ExternalProvider("duckduckgo", "DuckDuckGo", "https://duckduckgo.com/?q={q}"),
  bing: new ExternalProvider("bing", "Bing", "https://www.bing.com/search?q={q}"),
  google: new ExternalProvider("google", "Google", "https://www.google.com/search?q={q}"),
};
// Small bundled demo index so the Heltava Engine frontend is testable offline. NOT a real web index.
export const DEMO_INDEX = [
  { title: "Mozilla Developer Network — Web Docs", url: "https://developer.mozilla.org/", desc: "Resources for developers, by developers: HTML, CSS, JavaScript and Web APIs documentation." },
  { title: "Gecko — MDN Glossary", url: "https://developer.mozilla.org/en-US/docs/Glossary/Gecko", desc: "Gecko is the layout engine developed by the Mozilla Project and used in Firefox." },
  { title: "The Rust Programming Language", url: "https://www.rust-lang.org/", desc: "A language empowering everyone to build reliable and efficient software." },
  { title: "WHATWG HTML Standard", url: "https://html.spec.whatwg.org/", desc: "The living standard for HTML, maintained by the WHATWG." },
  { title: "Internet Archive", url: "https://archive.org/", desc: "A non-profit library of millions of free texts, movies, software, music and websites." },
  { title: "OpenStreetMap", url: "https://www.openstreetmap.org/", desc: "A map of the world, created by people like you and free to use under an open license." },
  { title: "Wikipedia — Web browser", url: "https://en.wikipedia.org/wiki/Web_browser", desc: "A web browser is an application for accessing websites on the World Wide Web." },
  { title: "Project Gutenberg", url: "https://www.gutenberg.org/", desc: "A library of over 75,000 free eBooks, mostly older works in the public domain." },
];
export function searchDemoIndex(q) {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  return DEMO_INDEX.map(r => ({ ...r, score: terms.reduce((s, t) => s + ((r.title + " " + r.desc + " " + r.url).toLowerCase().includes(t) ? 1 : 0), 0) }))
    .filter(r => r.score > 0).sort((a, b) => b.score - a.score);
}
export function looksLikeUrl(text) {
  const t = text.trim();
  if (/^heltava:\/\//i.test(t)) return true;
  if (/^https?:\/\//i.test(t)) return true;
  if (/^(localhost|127\.0\.0\.1)(:\d+)?(\/.*)?$/.test(t)) return true;
  return /^[^\s]+\.[a-z]{2,}([/?#].*)?$/i.test(t) && !t.includes(" ");
}
export function normalizeUrl(text) {
  const t = text.trim();
  if (/^(https?:|heltava:)/i.test(t)) return t;
  if (/^(localhost|127\.)/.test(t)) return "http://" + t;
  return "https://" + t;
}
