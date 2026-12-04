import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { buildIndex, searchIndex, suggestIndex } from "../search/backend/index.mjs";
import { createSearchServer, loadCorpus } from "../search/backend/server.mjs";
import { crawl, robotsAllows, extractPage } from "../search/backend/crawler.mjs";

const corpus = loadCorpus();
const built = buildIndex(corpus);
test("seed corpus ranks Gecko docs first and filters categories", () => {
  const all = searchIndex(built, "gecko browser engine", "all");
  assert.ok(all.length >= 2); assert.match(all[0].title + all[0].url, /Gecko/i);
  assert.equal(searchIndex(built, "zzqqx").length, 0);
  const maps = searchIndex(built, "maps", "maps");
  assert.ok(maps.length >= 1 && maps.every(r => r.type === "maps"));
  const news = searchIndex(built, "news", "news");
  assert.ok(news.length >= 1 && news.every(r => r.type === "news"));
});
test("suggestions come from the index (no AI)", () => {
  assert.ok(suggestIndex(built, "gecko").length >= 1);
  assert.equal(suggestIndex(built, "").length, 0);
});
test("search API server: ranked JSON, categories, suggestions, errors", async () => {
  const server = createSearchServer(corpus);
  await new Promise(r => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const health = await (await fetch(base + "/health")).json();
    assert.equal(health.documents, corpus.length); assert.equal(health.service, "heltava-engine-dev");
    const data = await (await fetch(base + "/v1/search?q=" + encodeURIComponent("gecko"))).json();
    assert.equal(data.engine, "Heltava Engine"); assert.equal(data.aiGeneratedAnswers, false);
    assert.ok(data.results.length >= 1);
    assert.equal((await fetch(base + "/v1/search")).status, 400);
    const sug = await (await fetch(base + "/v1/suggest?q=gecko")).json();
    assert.ok(Array.isArray(sug.suggestions));
  } finally { server.close(); }
});
test("robots rules and page extraction", () => {
  assert.equal(robotsAllows("User-agent: *\nDisallow: /private/", "/private/x"), false);
  assert.equal(robotsAllows("User-agent: *\nDisallow: /private/", "/public"), true);
  const doc = extractPage("<html><head><title> Test  Page </title><meta name='description' content='A test page about gecko'></head><body><p>Gecko renders web pages.</p></body></html>", "https://x.example/");
  assert.equal(doc.title, "Test Page"); assert.match(doc.desc, /gecko/);
});
test("crawler indexes a local site and respects robots.txt", async () => {
  const fixture = createServer((req, res) => {
    if (req.url === "/robots.txt") return res.end("User-agent: *\nDisallow: /private"), undefined;
    if (req.url === "/") { res.setHeader("content-type", "text/html"); return res.end("<title>Home Gecko</title><p>All about the Gecko engine.</p><a href='/private'>p</a>"); }
    if (req.url === "/private") { res.setHeader("content-type", "text/html"); return res.end("<title>Secret</title><p>should not be indexed</p>"); }
    res.writeHead(404); res.end();
    return undefined;
  });
  await new Promise(r => fixture.listen(0, r));
  const base = `http://127.0.0.1:${fixture.address().port}`;
  try {
    const docs = await crawl([base + "/"], { maxPages: 5, delayMs: 0 });
    assert.equal(docs.length, 1); assert.equal(docs[0].title, "Home Gecko");
    const idx = buildIndex(docs);
    assert.ok(searchIndex(idx, "gecko engine").length === 1);
    assert.equal(searchIndex(idx, "secret indexed").length, 0);
  } finally { fixture.close(); }
});
