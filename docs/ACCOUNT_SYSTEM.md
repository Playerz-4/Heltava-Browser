# Heltava Account — production design (0.1: mock only)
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
