// Heltava Engine — search API server (Node stdlib only). Traditional results only:
// GET /v1/search?q=..&cat=all|images|videos|news|maps  -> ranked documents (JSON)
// GET /v1/suggest?q=..                                  -> query suggestions
// GET /health
// Corpus: corpus.json (bundled seed) + corpus.local.json (crawler output, optional).
// This is a development backend skeleton — production needs a crawler fleet, a sharded
// index and ranking infrastructure (docs/SEARCH_ENGINE.md). Run: node search/backend/server.mjs (port 8788)
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { buildIndex, searchIndex, suggestIndex } from "./index.mjs";

export function loadCorpus(dir = new URL(".", import.meta.url).pathname) {
  const docs = JSON.parse(readFileSync(dir + "corpus.json", "utf8"));
  if (existsSync(dir + "corpus.local.json")) docs.push(...JSON.parse(readFileSync(dir + "corpus.local.json", "utf8")));
  return docs;
}
export function createSearchServer(docs) {
  const built = buildIndex(docs);
  const send = (res, code, obj) => { res.writeHead(code, { "content-type": "application/json", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "access-control-allow-origin": "*" }); res.end(JSON.stringify(obj)); };
  return createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/health") return send(res, 200, { service: "heltava-engine-dev", status: "ok", documents: docs.length });
    if (url.pathname === "/v1/search") {
      const q = (url.searchParams.get("q") || "").slice(0, 256), cat = url.searchParams.get("cat") || "all";
      if (!q.trim()) return send(res, 400, { error: "Missing query parameter q" });
      if (!["all", "images", "videos", "news", "maps"].includes(cat)) return send(res, 400, { error: "Unknown category" });
      return send(res, 200, { query: q, category: cat, engine: "Heltava Engine", aiGeneratedAnswers: false, results: searchIndex(built, q, cat) });
    }
    if (url.pathname === "/v1/suggest") {
      const q = (url.searchParams.get("q") || "").slice(0, 256);
      return send(res, 200, { query: q, suggestions: q ? suggestIndex(built, q) : [] });
    }
    return send(res, 404, { error: "Not found" });
  });
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.PORT || 8788);
  createSearchServer(loadCorpus()).listen(port, () => console.log(`Heltava Engine dev backend on http://localhost:${port} (seed corpus — not a web-scale index)`));
}
