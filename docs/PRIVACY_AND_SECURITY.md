# Privacy & Security
Implemented in 0.1 prototype: private tabs that do not write history; no telemetry; no external
requests except pages the user opens and (optionally) external search providers; settings stored
locally. Designed, requiring Gecko (not claimed as working): tracking protection content blocking,
cookie policies, website permission prompts, pop-up blocking, HTTPS-Only Mode, OS credential
store for passwords (never plaintext), signed updates, sandboxed extension permissions.
We do not invent security guarantees: features above are labelled with their true status in the UI.

## Hardening applied (0.11, dev servers)
Account server: 64KB request-body cap (413), JSON/type validation, 256-char password cap,
registration + login rate limiting, constant-work login (dummy scrypt for unknown users so
responses don't reveal account existence), `nosniff` / `no-store` / `no-referrer` headers.
Search backend: query length caps, security headers. Parsers (.helx ZIP, bookmark HTML)
are fuzz-tested — malformed input must parse-or-reject, never crash, and hostile markup is
stripped from bookmark titles. These are dev servers; production deployment still needs
TLS, a real database, edge rate limiting and a security review.
