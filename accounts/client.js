// Heltava Account API client (browser). Used when an account server URL is configured
// (Settings > Advanced); otherwise the UI falls back to the labelled local mock.
export class HeltavaAccountClient {
  constructor(baseUrl) { this.baseUrl = baseUrl.replace(/\/$/, ""); }
  async call(path, { method = "GET", body, token } = {}) {
    const res = await fetch(this.baseUrl + path, { method, headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Account server error (${res.status})`);
    return data;
  }
  register(email, username, password) { return this.call("/v1/register", { method: "POST", body: { email, username, password } }); }
  async login(identifier, password) { const s = await this.call("/v1/login", { method: "POST", body: { identifier, password } }); localStorage.setItem("heltava.v0.1.accountToken", s.token); return s; }
  me() { return this.call("/v1/me", { token: localStorage.getItem("heltava.v0.1.accountToken") }); }
  syncGet(collection) { return this.call(`/v1/sync/${collection}`, { token: localStorage.getItem("heltava.v0.1.accountToken") }); }
  syncPut(collection, blob, baseVersion) { return this.call(`/v1/sync/${collection}`, { method: "PUT", token: localStorage.getItem("heltava.v0.1.accountToken"), body: { blob, baseVersion } }); }
  async logout() { try { await this.call("/v1/logout", { method: "POST", token: localStorage.getItem("heltava.v0.1.accountToken") }); } finally { localStorage.removeItem("heltava.v0.1.accountToken"); } }
}
