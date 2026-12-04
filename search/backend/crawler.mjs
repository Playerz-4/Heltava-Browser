// Heltava Engine crawler (skeleton, Node stdlib fetch). Fetches pages, extracts
// title/description/text, and emits corpus documents. Respects robots.txt Disallow
// rules for User-agent: *. Politeness: sequential fetches, 250ms delay, page cap.
// Usage: node search/backend/crawler.mjs https://example.org/ [more urls] > additions.json
// Output docs can be merged into search/backend/corpus.local.json (loaded by server.mjs).
import { setTimeout as sleep } from "node:timers/promises";

export function robotsAllows(robotsText, path) {
  let applies = false;
  for (const line of (robotsText || "").split(/\r?\n/)) {
    const [key, ...rest] = line.split(":"); const value = rest.join(":").trim();
    if (/^user-agent$/i.test(key.trim())) applies = value === "*";
    else if (applies && /^disallow$/i.test(key.trim()) && value && path.startsWith(value)) return false;
  }
  return true;
}
export const extractPage = (html, url) => {
  const title = (html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] || url).replace(/\s+/g, " ").trim();
  const desc = (html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)/i)?.[1]
    || html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description/i)?.[1] || "").trim();
  const body = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 4000);
  return { title, url, desc: desc || body.slice(0, 180), body, tags: [], type: "all" };
};
export async function crawl(urls, { maxPages = 10, delayMs = 250, fetchImpl = fetch } = {}) {
  const docs = [], seen = new Set(), queue = [...urls], robotsCache = new Map();
  while (queue.length && docs.length < maxPages) {
    const url = queue.shift();
    if (seen.has(url)) continue; seen.add(url);
    try {
      const u = new URL(url);
      if (!robotsCache.has(u.origin)) {
        robotsCache.set(u.origin, await (await fetchImpl(u.origin + "/robots.txt")).text().catch(() => ""));
      }
      if (!robotsAllows(robotsCache.get(u.origin), u.pathname)) continue;
      const res = await fetchImpl(url);
      if (!res.ok || !(res.headers.get("content-type") || "").includes("text/html")) continue;
      const html = await res.text();
      const doc = extractPage(html, url); docs.push(doc);
      for (const m of html.matchAll(/href=["'](https?:\/\/[^"']+)["']/g)) {
        try { const link = new URL(m[1]); if (link.origin === u.origin && !seen.has(link.href)) queue.push(link.href); } catch {}
      }
      if (delayMs) await sleep(delayMs);
    } catch { /* unreachable / non-HTML pages are skipped, never fatal */ }
  }
  return docs;
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const docs = await crawl(process.argv.slice(2));
  console.log(JSON.stringify(docs, null, 1));
  console.error(`Crawled ${docs.length} page(s)`);
}
