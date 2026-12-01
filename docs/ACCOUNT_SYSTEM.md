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
