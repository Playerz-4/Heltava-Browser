import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { rewriteHtml, handleProxy, readerHtml } from "../tools/webproxy.mjs";

test("rewrites navigation through the proxy and resources to the origin", () => {
  const html = `<a href="/next">n</a><a href="https://other.example/x">o</a><img src="i.png"><link href="s.css"><form action="/go"></form><meta http-equiv="Content-Security-Policy" content="frame-ancestors 'none'">`;
  const out = rewriteHtml(html, "https://site.example/dir/page");
  assert.ok(out.includes('href="/proxy?url=https%3A%2F%2Fsite.example%2Fnext"'));
  assert.ok(out.includes('src="https://site.example/dir/i.png"'));
  assert.ok(out.includes('href="https://site.example/dir/s.css"'));
  assert.ok(!out.includes("Content-Security-Policy"));
});
test("proxy handler strips framing protection by omission and rejects bad schemes", async () => {
  const origin = createServer((req, res) => { res.writeHead(200, { "content-type": "text/html", "x-frame-options": "DENY" }); res.end('<title>Fixture</title><a href="/two">two</a>'); });
  await new Promise(r => origin.listen(0, r));
  const base = `http://127.0.0.1:${origin.address().port}`;
  try {
    const r = await handleProxy(new URL(`http://dev/proxy?url=${encodeURIComponent(base + "/one")}`));
    assert.equal(r.status, 200); assert.ok(r.body.includes("/proxy?url="));
    assert.equal((await handleProxy(new URL("http://dev/proxy?url=javascript:alert(1)"))).status, 400);
    assert.equal((await handleProxy(new URL("http://dev/proxy"))).status, 400);
    const reader = await handleProxy(new URL(`http://dev/proxy?url=${encodeURIComponent(base + "/one")}&reader=1`));
    assert.ok(reader.body.includes("Reader view"));
  } finally { origin.close(); }
});
test("reader view escapes markup from the source page", () => {
  const html = readerHtml({ title: "<b>x</b>", body: "One. Two. Three. Four. Five." }, "https://e.example/");
  assert.ok(!html.includes("<b>x</b>")); assert.ok(html.includes("Reader view"));
});
