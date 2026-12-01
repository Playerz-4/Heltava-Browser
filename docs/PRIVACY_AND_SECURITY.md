# Privacy & Security
Implemented in 0.1 prototype: private tabs that do not write history; no telemetry; no external
requests except pages the user opens and (optionally) external search providers; settings stored
locally. Designed, requiring Gecko (not claimed as working): tracking protection content blocking,
cookie policies, website permission prompts, pop-up blocking, HTTPS-Only Mode, OS credential
store for passwords (never plaintext), signed updates, sandboxed extension permissions.
We do not invent security guarantees: features above are labelled with their true status in the UI.
