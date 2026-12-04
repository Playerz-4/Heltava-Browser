# Heltava Account — production design (dev server skeleton implemented in 0.5)

**Implemented (0.5):** `accounts/server/server.mjs` — dependency-free Node dev server (`/v1/register|login|me|logout`, scrypt+salt password hashing, hashed session tokens, login rate limiting, JSON-file storage) with integration tests proving passwords are never stored in plaintext; `accounts/client.js` browser client, used automatically when a server URL is set in Settings → Advanced. **Still not production:** see requirements below before any public deployment.
Prototype `accounts/mock-auth.js` is local-only, salted-hash (SHA-256 demo), clearly labelled,
and accepts only passwords matching the locally registered hash — it is not "any password works"
fake auth, but it is **not** production authentication and stores data only in this profile.

Production requirements before any real account ships:
- Server-side service (separate repo): Argon2id password hashing, TLS 1.3, email verification,
  rate-limited login, breach-password screening, account recovery via signed tokens.
- Sessions: short-lived access tokens + rotating refresh tokens, httpOnly/Secure/SameSite cookies
  for web flows; device keys for sync with end-to-end encryption of synced payloads
  (bookmarks/settings encrypted client-side; server stores ciphertext).
- Browsing never requires an account. Account-gated: sync, cloud bookmarks/settings/preferences,
  extension wishlist, profile, cross-device sync. Passwords never stored in plaintext anywhere.

## Sync (implemented 0.7, dev-grade E2EE)
- Collections: `bookmarks`, `settings`, `preferences` via `GET/PUT /v1/sync/:collection` (auth required, optimistic versioning — stale writers get HTTP 409, never silent overwrite).
- Client: `accounts/sync.js` derives an AES-GCM key from the account password (PBKDF2-HMAC-SHA256, 100k iterations, salt `heltava-sync-v1:<username>`) and encrypts payloads with random IVs. **The server stores only ciphertext** — integration tests read the server's data file and assert bookmark titles/URLs never appear in it.
- Last-write-wins by payload timestamp; conflicts surface to the user. Key lives in memory only.
- Production hardening still required: Argon2id key derivation, key rotation + device pairing/recovery keys, per-device revoke, encrypted-at-rest server storage, TLS everywhere.
