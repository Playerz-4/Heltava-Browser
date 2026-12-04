// Heltava dev server: serves the prototype AND the dev browsing proxy (/proxy).
// `npm start` -> http://localhost:8000   (the Gecko build replaces both halves)
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, normalize, extname } from "node:path";
import { handleProxy } from "./tools/webproxy.mjs";

const ROOT = new URL(".", import.meta.url).pathname;
const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".ico": "image/x-icon", ".svg": "image/svg+xml", ".md": "text/markdown" };
const port = Number(process.env.PORT || 8000);
createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/proxy") {
    const r = await handleProxy(url);
    res.writeHead(r.status, { "content-type": r.type, "cache-control": "no-store", "x-content-type-options": "nosniff" });
    return res.end(r.body);
  }
  let path = normalize(join(ROOT, url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname)));
  if (!path.startsWith(normalize(ROOT))) { res.writeHead(403); return res.end("Forbidden"); }
  try {
    const data = await readFile(path);
    res.writeHead(200, { "content-type": MIME[extname(path)] || "application/octet-stream", "cache-control": "no-store" });
    res.end(data);
  } catch { res.writeHead(404, { "content-type": "text/plain" }); res.end("Not found"); }
}).listen(port, "0.0.0.0", () => console.log(`Heltava dev server on http://0.0.0.0:${port} (prototype + dev browsing proxy)`));
