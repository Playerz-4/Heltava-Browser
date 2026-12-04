// Heltava Sync — end-to-end encrypted collection sync.
// Design: the server stores ONLY ciphertext. A sync key is derived on the client from
// the account password (PBKDF2, per-user salt = username, separate context string so it
// is never the auth credential itself), payloads are AES-GCM encrypted with a random IV.
// Production hardening (key stretching with Argon2, key rotation, device pairing) is in
// docs/ACCOUNT_SYSTEM.md. Collections: bookmarks | settings | preferences.
const te = new TextEncoder(), td = new TextDecoder();
const b64 = bytes => btoa(String.fromCharCode(...bytes));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const SYNC_COLLECTIONS = ["bookmarks", "settings", "preferences"];

export async function deriveSyncKey(password, username) {
  const base = await crypto.subtle.importKey("raw", te.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: te.encode("heltava-sync-v1:" + username.toLowerCase()), iterations: 100000, hash: "SHA-256" },
    base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function encryptJSON(key, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, te.encode(JSON.stringify(obj)));
  return JSON.stringify({ v: 1, iv: b64(iv), data: b64(new Uint8Array(cipher)) });
}
export async function decryptJSON(key, blob) {
  const { iv, data } = JSON.parse(blob);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, key, unb64(data));
  return JSON.parse(td.decode(plain));
}
// Transport is injected: { get(collection) -> {blob, version, updatedAt},
//                           put(collection, blob, baseVersion) -> {version, updatedAt} }
// so the same engine works in the browser (accounts/client.js) and in Node tests.
export class SyncEngine {
  constructor(transport, key) { this.transport = transport; this.key = key; }
  async push(collection, data, updatedAt = Date.now()) {
    const current = await this.transport.get(collection);
    const blob = await encryptJSON(this.key, { data, updatedAt });
    const result = await this.transport.put(collection, blob, current.version || 0);
    return { action: "pushed", version: result.version, updatedAt: result.updatedAt };
  }
  async pull(collection) {
    const current = await this.transport.get(collection);
    if (!current.blob) return null;
    const payload = await decryptJSON(this.key, current.blob);
    return { data: payload.data, updatedAt: payload.updatedAt, version: current.version };
  }
  // Last-write-wins by payload timestamp; never merges silently on conflict.
  async sync(collection, localData, localUpdatedAt = 0) {
    const current = await this.transport.get(collection);
    if (!current.blob) {
      const blob = await encryptJSON(this.key, { data: localData, updatedAt: localUpdatedAt || Date.now() });
      const r = await this.transport.put(collection, blob, 0);
      return { action: "pushed", version: r.version };
    }
    const payload = await decryptJSON(this.key, current.blob);
    if ((payload.updatedAt || 0) >= (localUpdatedAt || 0)) return { action: "pulled", data: payload.data, version: current.version, updatedAt: payload.updatedAt };
    try {
      const blob = await encryptJSON(this.key, { data: localData, updatedAt: localUpdatedAt });
      const r = await this.transport.put(collection, blob, current.version);
      return { action: "pushed", version: r.version };
    } catch (e) { return { action: "conflict", error: e.message }; }
  }
}
