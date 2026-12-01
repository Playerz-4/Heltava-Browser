// Heltava Account — development server skeleton (Node stdlib only, no dependencies).
// ⚠ Dev skeleton, NOT production: in production this becomes a hardened service
// (TLS termination, email verification, rate limiting at the edge, Argon2id via a
// vetted library, DB storage, audit logs — see docs/ACCOUNT_SYSTEM.md).
// Here: scrypt password hashing with per-user salt (node:crypto), session tokens
// stored only as SHA-256 hashes, passwords never stored or logged in plaintext.
// Run: HELTAVA_ACCOUNTS_FILE=./accounts.json node accounts/server/server.mjs  (port 8787)
import { createServer } from "node:http";
import { scryptSync, randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const hashToken = t => createHash("sha256").update(t).digest("hex");
const hashPassword = (password, salt) => scryptSync(password, salt, 64).toString("hex");

export function createAccountServer({ dataFile = null } = {}) {
  const db = dataFile && existsSync(dataFile) ? JSON.parse(readFileSync(dataFile, "utf8")) : { users: {}, sessions: {}, sync: {} };
  if (!db.sync) db.sync = {};
  const save = () => { if (dataFile) writeFileSync(dataFile, JSON.stringify(db, null, 2)); };
  const attempts = new Map(); // ip -> [timestamps] (basic login rate limit: 10 / 5 min)
  const MAX_BODY = 65536; // 64KB — auth/sync payloads are small; anything bigger is abuse
  const send = (res, code, obj) => { res.writeHead(code, { "content-type": "application/json", "x-content-type-options": "nosniff", "cache-control": "no-store", "referrer-policy": "no-referrer", "access-control-allow-origin": "*", "access-control-allow-headers": "content-type,authorization", "access-control-allow-methods": "GET,POST,OPTIONS" }); res.end(JSON.stringify(obj)); };
  const readBody = req => new Promise((resolve, reject) => { const chunks = []; let size = 0, tooLarge = false; req.on("data", c => { size += c.length; if (size > MAX_BODY) tooLarge = true; else if (!tooLarge) chunks.push(c); }); req.on("end", () => tooLarge ? reject(Object.assign(new Error("Request body too large"), { status: 413 })) : resolve(Buffer.concat(chunks).toString())); req.on("error", reject); });
  const server = createServer(async (req, res) => {
    if (req.method === "OPTIONS") return send(res, 204, {});
    let body = {};
    if (req.method === "POST" || req.method === "PUT") {
      try { body = JSON.parse((await readBody(req)) || "{}"); } catch (e) { return send(res, e.status || 400, { error: e.status ? e.message : "Invalid JSON" }); }
      if (!body || typeof body !== "object" || Array.isArray(body)) return send(res, 400, { error: "JSON object required" });
    }
    const url = new URL(req.url, "http://localhost");
    if (req.method === "POST" && url.pathname === "/v1/register") {
      const regList = (attempts.get("reg:" + req.socket.remoteAddress) || []).filter(x => Date.now() - x < 300000);
      if (regList.length >= 20) return send(res, 429, { error: "Too many registration attempts" });
      regList.push(Date.now()); attempts.set("reg:" + req.socket.remoteAddress, regList);
      const { email, username, password } = body;
      if ([email, username, password].some(v => typeof v !== "string")) return send(res, 400, { error: "email, username and password must be strings" });
      if (password.length > 256) return send(res, 400, { error: "Password too long (max 256)" });
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email || "")) return send(res, 400, { error: "Valid email required" });
      if (!/^[a-zA-Z0-9_]{3,20}$/.test(username || "")) return send(res, 400, { error: "Username must be 3-20 letters, numbers or underscores" });
      if ((password || "").length < 8) return send(res, 400, { error: "Password must be at least 8 characters" });
      if (db.users[username.toLowerCase()] || Object.values(db.users).some(u => u.email === email.toLowerCase())) return send(res, 409, { error: "Username or email already registered" });
      const salt = randomBytes(16).toString("hex");
      db.users[username.toLowerCase()] = { email: email.toLowerCase(), username, salt, passwordHash: hashPassword(password, salt), createdAt: Date.now() };
      save(); return send(res, 201, { username, email: email.toLowerCase() });
    }
    if (req.method === "POST" && url.pathname === "/v1/login") {
      const now = Date.now(), list = (attempts.get(req.socket.remoteAddress) || []).filter(t => now - t < 300000);
      if (list.length >= 10) return send(res, 429, { error: "Too many login attempts, try again later" });
      list.push(now); attempts.set(req.socket.remoteAddress, list);
      const { identifier, password } = body;
      if (typeof identifier !== "string" || typeof password !== "string" || password.length > 256) return send(res, 400, { error: "identifier and password must be strings" });
      const user = db.users[identifier.toLowerCase()] || Object.values(db.users).find(u => u.email === identifier.toLowerCase());
      // Always run scrypt (dummy salt for unknown users) so response timing does not reveal account existence.
      const candidate = hashPassword(password, user ? user.salt : "0".repeat(32));
      if (!user || !timingSafeEqual(Buffer.from(candidate, "hex"), Buffer.from(user.passwordHash, "hex"))) return send(res, 401, { error: "Invalid credentials" });
      const token = randomBytes(32).toString("hex");
      db.sessions[hashToken(token)] = { username: user.username, expires: now + 7 * 86400000 };
      save(); return send(res, 200, { token, username: user.username, email: user.email });
    }
    const auth = (req.headers.authorization || "").replace(/^Bearer /, "");
    const session = auth && db.sessions[hashToken(auth)];
    if (req.method === "GET" && url.pathname === "/v1/me") {
      if (!session || session.expires < Date.now()) return send(res, 401, { error: "Not signed in" });
      const user = db.users[session.username.toLowerCase()];
      return send(res, 200, { username: user.username, email: user.email, createdAt: user.createdAt });
    }
    if (req.method === "POST" && url.pathname === "/v1/logout") {
      if (auth) delete db.sessions[hashToken(auth)]; save(); return send(res, 200, { ok: true });
    }
    // --- Sync collections: server stores ONLY client-encrypted blobs (E2EE). ---
    if (url.pathname.startsWith("/v1/sync/")) {
      const authH = (req.headers.authorization || "").replace(/^Bearer /, "");
      const sess = authH && db.sessions[hashToken(authH)];
      const user = sess && sess.expires >= Date.now() ? db.users[sess.username.toLowerCase()] : null;
      if (!user) return send(res, 401, { error: "Not signed in" });
      const collection = decodeURIComponent(url.pathname.slice("/v1/sync/".length));
      if (!["bookmarks", "settings", "preferences"].includes(collection)) return send(res, 400, { error: "Unknown sync collection" });
      const mine = (db.sync[user.username.toLowerCase()] ||= {});
      const current = mine[collection] || { blob: null, version: 0, updatedAt: null };
      if (req.method === "GET") return send(res, 200, { collection, ...current });
      if (req.method === "PUT") {
        if (typeof body.blob !== "string" || body.blob.length > 1048576) return send(res, 400, { error: "blob must be a string up to 1MB" });
        if ((body.baseVersion || 0) !== current.version) return send(res, 409, { error: "Version conflict", version: current.version, updatedAt: current.updatedAt });
        mine[collection] = { blob: body.blob, version: current.version + 1, updatedAt: Date.now() };
        save(); return send(res, 200, { collection, version: mine[collection].version, updatedAt: mine[collection].updatedAt });
      }
    }
    if (req.method === "GET" && url.pathname === "/health") return send(res, 200, { service: "heltava-accounts-dev", status: "ok" });
    return send(res, 404, { error: "Not found" });
  });
  return server;
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.PORT || 8787);
  createAccountServer({ dataFile: process.env.HELTAVA_ACCOUNTS_FILE || null }).listen(port, () => console.log(`Heltava Account dev server on http://localhost:${port} (dev skeleton — not production)`));
}
