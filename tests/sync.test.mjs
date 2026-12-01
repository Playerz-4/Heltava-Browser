import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAccountServer } from "../accounts/server/server.mjs";
import { deriveSyncKey, encryptJSON, decryptJSON, SyncEngine } from "../accounts/sync.js";

test("AES-GCM sync crypto roundtrip; wrong key cannot decrypt", async () => {
  const key = await deriveSyncKey("correct horse", "alice_1");
  const blob = await encryptJSON(key, { data: [{ title: "Secret Bookmark" }] });
  assert.ok(!blob.includes("Secret Bookmark"), "ciphertext must not contain plaintext");
  assert.deepEqual((await decryptJSON(key, blob)).data[0].title, "Secret Bookmark");
  const wrong = await deriveSyncKey("wrong password", "alice_1");
  await assert.rejects(() => decryptJSON(wrong, blob));
});
test("E2EE sync against the account server: ciphertext at rest, second device decrypts, conflicts surface", async () => {
  const dataFile = join(mkdtempSync(join(tmpdir(), "heltava-sync-")), "accounts.json");
  const server = createAccountServer({ dataFile });
  await new Promise(r => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (p, b, token) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) }, body: JSON.stringify(b) });
  try {
    await post("/v1/register", { email: "a@b.co", username: "alice_1", password: "correct horse" });
    const { token } = await (await post("/v1/login", { identifier: "alice_1", password: "correct horse" })).json();
    assert.equal((await fetch(base + "/v1/sync/bookmarks")).status, 401);
    const transport = {
      get: async c => await (await fetch(`${base}/v1/sync/${c}`, { headers: { authorization: "Bearer " + token } })).json(),
      put: async (c, blob, baseVersion) => { const r = await fetch(`${base}/v1/sync/${c}`, { method: "PUT", headers: { "content-type": "application/json", authorization: "Bearer " + token }, body: JSON.stringify({ blob, baseVersion }) }); const j = await r.json(); if (!r.ok) throw new Error(j.error); return j; },
    };
    const key = await deriveSyncKey("correct horse", "alice_1");
    const device1 = new SyncEngine(transport, key);
    const bookmarks = [{ title: "My Private Bookmark", url: "https://example.org/secret" }];
    assert.equal((await device1.sync("bookmarks", bookmarks, 1000)).action, "pushed");
    // Privacy proof: the server's own data file must not contain the plaintext.
    assert.ok(!readFileSync(dataFile, "utf8").includes("My Private Bookmark"));
    assert.ok(!readFileSync(dataFile, "utf8").includes("example.org/secret"));
    // Second device: same account + password pulls and decrypts.
    const device2 = new SyncEngine(transport, await deriveSyncKey("correct horse", "alice_1"));
    const pulled = await device2.sync("bookmarks", [], 0);
    assert.equal(pulled.action, "pulled"); assert.deepEqual(pulled.data, bookmarks);
    // Stale writer gets a version conflict from the server, not silent overwrite.
    await assert.rejects(() => transport.put("bookmarks", "x", 0), /Version conflict/);
    // Newer local data pushes a new version.
    const updated = [...bookmarks, { title: "Second", url: "https://example.org/2" }];
    assert.equal((await device1.sync("bookmarks", updated, Date.now())).action, "pushed");
    assert.deepEqual((await device2.pull("bookmarks")).data, updated);
  } finally { server.close(); }
});
