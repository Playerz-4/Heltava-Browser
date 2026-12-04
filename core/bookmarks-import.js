// Bookmark HTML import — parses the NETSCAPE-Bookmark-file-1 format exported by
// Firefox, Chrome, Edge and most browsers. Pure string parsing (no DOM), so it is
// unit-testable in Node and identical in the browser. Only http(s) links are kept:
// place:/javascript:/data: entries from exports are skipped, never executed.
export function decodeEntities(s) {
  return String(s || "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));
}
const stripTags = s => String(s || "").replace(/<[^>]+>/g, "").trim();
export function parseBookmarksHTML(html) {
  const results = [];
  const folderStack = [];
  let pendingFolder = null;
  const token = /<dt><h3[^>]*>([\s\S]*?)<\/h3>|<dt><a\s[^>]*?href\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a>|<dl>|<\/dl>/gi;
  let m;
  while ((m = token.exec(html)) !== null) {
    if (m[1] !== undefined) pendingFolder = decodeEntities(stripTags(m[1]));
    else if (m[2] !== undefined || m[3] !== undefined) {
      const url = decodeEntities(m[2] ?? m[3]);
      const title = decodeEntities(stripTags(m[4])) || url;
      if (!/^https?:\/\//i.test(url)) continue; // skip place:, javascript:, data:, chrome:// etc.
      results.push({ title, url, folder: folderStack.filter(Boolean).join(" / ") });
    } else if (/^<dl>/i.test(m[0])) { folderStack.push(pendingFolder); pendingFolder = null; }
    else if (/^<\/dl>/i.test(m[0])) folderStack.pop();
  }
  // de-duplicate by URL, first occurrence wins
  const seen = new Set();
  return results.filter(b => (seen.has(b.url) ? false : (seen.add(b.url), true)));
}
export function mergeBookmarks(existing, imported) {
  const urls = new Set(existing.map(b => b.url));
  const added = imported.filter(b => !urls.has(b.url));
  return { merged: [...existing, ...added], added: added.length };
}
