// Heltava dev browsing proxy — a DEVELOPMENT bridge, not part of the product engine.
// Why it exists: the prototype renders pages in an iframe, and most sites send
// X-Frame-Options/CSP frame-ancestors that block that. The proxy fetches the page,
// drops those framing headers, and rewrites links/forms back through itself so
// navigation stays inside the tab. Resource URLs (images/CSS/scripts) are made
// absolute to the origin so assets load directly. Heavy JS apps may still break —
// the real fix is Gecko; this makes the prototype genuinely browsable meanwhile.
const proxify = (u, base) => { try { const abs = new URL(u, base); return /^https?:$/.test(abs.protocol) ? "/proxy?url=" + encodeURIComponent(abs.href) : u; } catch { return u; } };
const direct = (u, base) => { try { return new URL(u, base).href; } catch { return u; } };
export function rewriteHtml(html, pageUrl) {
  let out = String(html).replace(/<meta[^>]+http-equiv\s*=\s*["']?content-security-policy["']?[^>]*>/gi, "");
  out = out.replace(/(<a\b[^>]*?\bhref\s*=\s*)(["'])(.*?)\2/gi, (m, p, q, u) => p + q + proxify(u, pageUrl) + q);
  out = out.replace(/(<form\b[^>]*?\baction\s*=\s*)(["'])(.*?)\2/gi, (m, p, q, u) => p + q + proxify(u || pageUrl, pageUrl) + q);
  out = out.replace(/(<(?:img|script|source|video|audio|input)\b[^>]*?\bsrc\s*=\s*)(["'])(.*?)\2/gi, (m, p, q, u) => p + q + direct(u, pageUrl) + q);
  out = out.replace(/(<link\b[^>]*?\bhref\s*=\s*)(["'])(.*?)\2/gi, (m, p, q, u) => p + q + direct(u, pageUrl) + q);
  return out;
}
const escHtml = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export function readerHtml(doc, url) {
  const sentences = (doc.body || "").split(/(?<=[.!?])\s+/).filter(Boolean);
  const paras = [];
  for (let i = 0; i < sentences.length; i += 4) paras.push(sentences.slice(i, i + 4).join(" "));
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escHtml(doc.title)} — Reader</title>
<style>body{font-family:Georgia,serif;max-width:680px;margin:40px auto;padding:0 20px;line-height:1.7;background:#fff;color:#111}h1{font-size:26px}.src{color:#666;font-size:13px}</style></head>
<body><p class="src">Reader view · <a href="${escHtml(url)}">${escHtml(url)}</a> · Extracted locally by Heltava — scripts and styling removed.</p>
<h1>${escHtml(doc.title)}</h1>${paras.map(p => `<p>${escHtml(p)}</p>`).join("") || "<p>No readable text extracted.</p>"}</body></html>`;
}
import { request as httpsRequest } from "node:https";
import { readFileSync, existsSync } from "node:fs";
import dns from "node:dns";
try { dns.setDefaultResultOrder("ipv4first"); } catch {}
// Fetch with a system-CA fallback: sandboxes/corporate networks that TLS-intercept
// with a locally-installed CA break Node's bundled CA store (curl/Python cope via
// the OS store). We retry once with the OS bundle — verification stays ON.
function systemCA() {
  for (const f of ["/etc/ssl/certs/ca-certificates.crt", "/etc/pki/tls/certs/ca-bundle.crt", "/etc/ssl/cert.pem"]) {
    try { if (existsSync(f)) return readFileSync(f); } catch {}
  }
  return undefined;
}
function httpsFetchRaw(url, redirects = 0) {
  return new Promise((resolve, reject) => {
    const ca = systemCA();
    const req = httpsRequest(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; Heltava/1.1 Alpha; dev-proxy)" }, ...(ca ? { ca } : {}) }, res => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects < 5)
        return resolve(httpsFetchRaw(new URL(res.headers.location, url).href, redirects + 1));
      const chunks = []; res.on("data", c => chunks.push(c));
      res.on("end", () => resolve({ status: res.statusCode, url, headers: { get: n => res.headers[n.toLowerCase()] || null }, arrayBuffer: async () => Buffer.concat(chunks) }));
    });
    req.on("error", reject); req.end();
  });
}
async function fetchDefault(url) {
  try { return await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; Heltava/1.1 Alpha; dev-proxy)" }, redirect: "follow" }); }
  catch (e) { return httpsFetchRaw(url); }
}
export async function handleProxy(reqUrl, fetchImpl = fetchDefault) {
  const target = reqUrl.searchParams.get("url");
  if (!target) return { status: 400, type: "text/plain", body: "Missing url parameter" };
  let url;
  try { url = new URL(target); if (!/^https?:$/.test(url.protocol)) throw new Error("scheme"); }
  catch { return { status: 400, type: "text/plain", body: "Only http(s) URLs can be proxied" }; }
  let res;
  try { res = await fetchImpl(url.href); }
  catch (e) { return { status: 502, type: "text/plain", body: "Could not fetch " + url.href + " (" + e.message + ")" }; }
  const finalUrl = res.url || url.href;
  const type = res.headers.get("content-type") || "application/octet-stream";
  const bytes = Buffer.from(await res.arrayBuffer());
  if (type.includes("text/html")) {
    const html = bytes.toString("utf8");
    if (reqUrl.searchParams.get("reader") === "1") {
      const { extractPage } = await import("../search/backend/crawler.mjs");
      return { status: 200, type: "text/html; charset=utf-8", body: readerHtml(extractPage(html, finalUrl), finalUrl) };
    }
    // No x-frame-options / CSP headers are forwarded: framing is allowed by omission.
    return { status: res.status, type: "text/html; charset=utf-8", body: rewriteHtml(html, finalUrl) };
  }
  return { status: res.status, type, body: bytes };
}
