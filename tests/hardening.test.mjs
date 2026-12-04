import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createAccountServer } from "../accounts/server/server.mjs";
import { parseHelx } from "../extensions/helx-package.js";
import { parseBookmarksHTML } from "../core/bookmarks-import.js";

async function withServer(fn) {
  const server = createAccountServer({});
  await new Promise(r => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try { await fn(base); } finally { server.close(); }
}
const post = (base, p, raw, headers = {}) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: raw });
test("account server rejects oversized bodies, bad JSON, wrong types; sets security headers", () => withServer(async base => {
  assert.equal((await post(base, "/v1/register", "x".repeat(70000))).status, 413);
  assert.equal((await post(base, "/v1/register", "{not json")).status, 400);
  assert.equal((await post(base, "/v1/register", JSON.stringify({ email: 5, username: "bob_1", password: "long enough" }))).status, 400);
  assert.equal((await post(base, "/v1/register", JSON.stringify({ email: "a@b.co", username: "bob_1", password: "y".repeat(300) }))).status, 400);
  const health = await fetch(base + "/health");
  assert.equal(health.headers.get("x-content-type-options"), "nosniff");
  assert.equal(health.headers.get("cache-control"), "no-store");
  // unknown user and wrong password are indistinguishable (same status + message)
  await post(base, "/v1/register", JSON.stringify({ email: "a@b.co", username: "bob_1", password: "correct horse" }));
  const unknown = await (await post(base, "/v1/login", JSON.stringify({ identifier: "nobody", password: "whatever123" }))).json();
  const wrongPw = await (await post(base, "/v1/login", JSON.stringify({ identifier: "bob_1", password: "whatever123" }))).json();
  assert.deepEqual(unknown, wrongPw);
}));
test(".helx parser survives fuzzed packages (parses or throws Error, never crashes)", async () => {
  const original = readFileSync("extensions/samples/sample.helx");
  let parsed = 0, rejected = 0;
  for (let i = 0; i < 60; i++) {
    const mutated = Buffer.from(original);
    for (let j = 0; j < 12; j++) mutated[Math.floor(Math.random() * mutated.length)] = Math.floor(Math.random() * 256);
    try { await parseHelx(mutated.buffer.slice(mutated.byteOffset, mutated.byteOffset + mutated.byteLength)); parsed++; }
    catch (e) { assert.ok(e instanceof Error); rejected++; }
  }
  assert.ok(parsed + rejected === 60);
  await assert.rejects(() => parseHelx(new ArrayBuffer(0)), Error);
  await assert.rejects(() => parseHelx(original.buffer.slice(0, 40)), Error);
});
test("bookmark parser is robust to hostile/malformed HTML", () => {
  const evil = `<DL><DT><A HREF="https://ok.example/">"><script>alert(1)</script></A><DT><A HREF="https://x.example/"><img src=x onerror=alert(1)>Title</A></DL`.repeat(50);
  const out = parseBookmarksHTML(evil);
  assert.ok(out.length >= 2);
  assert.ok(out.every(b => !b.title.includes("<script") && !b.title.includes("<img")), "markup stripped from titles");
  assert.deepEqual(parseBookmarksHTML("<".repeat(100000)), []);
  assert.deepEqual(parseBookmarksHTML(""), []);
});
