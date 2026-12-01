// ⚠ PROTOTYPE MOCK AUTHENTICATION — local only, NO server. For 0.1 Alpha UI/flow testing.
// Production design: server-side accounts (Argon2id password hashing, TLS, httpOnly secure session
// cookies / OAuth-style tokens, rate limiting, email verification). See docs/ACCOUNT_SYSTEM.md.
// Here passwords are NEVER stored in plaintext: salted SHA-256 via Web Crypto (demo-grade only).
const KEY = "heltava.v0.1.mockUsers", SESSION = "heltava.v0.1.session";
const enc = new TextEncoder();
const bufToHex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
async function hash(password, salt) {
  return bufToHex(await crypto.subtle.digest("SHA-256", enc.encode(salt + ":" + password)));
}
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const save = u => localStorage.setItem(KEY, JSON.stringify(u));
export const mockAuth = {
  notice: "Prototype mock authentication — accounts exist only in this browser profile. No data leaves your device. This is NOT production authentication.",
  async register({ email, username, password }) {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("Enter a valid email address.");
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) throw new Error("Username must be 3–20 letters, numbers or underscores.");
    if (password.length < 8) throw new Error("Password must be at least 8 characters.");
    const users = load();
    if (users[username.toLowerCase()]) throw new Error("That username is already registered (locally).");
    if (Object.values(users).some(u => u.email === email.toLowerCase())) throw new Error("That email is already registered (locally).");
    const salt = bufToHex(crypto.getRandomValues(new Uint8Array(16)));
    users[username.toLowerCase()] = { email: email.toLowerCase(), username, salt, passwordHash: await hash(password, salt), createdAt: Date.now() };
    save(users); return this.signIn(username, password);
  },
  async signIn(identifier, password) {
    const users = load();
    const user = users[identifier.toLowerCase()] || Object.values(users).find(u => u.email === identifier.toLowerCase());
    if (!user) throw new Error("No local account found for that identifier.");
    if ((await hash(password, user.salt)) !== user.passwordHash) throw new Error("Incorrect password.");
    localStorage.setItem(SESSION, JSON.stringify({ username: user.username, since: Date.now() }));
    return { username: user.username, email: user.email };
  },
  current() { try { const s = JSON.parse(localStorage.getItem(SESSION)); if (!s) return null; const u = load()[s.username.toLowerCase()]; return u ? { username: u.username, email: u.email } : null; } catch { return null; } },
  signOut() { localStorage.removeItem(SESSION); },
};
export const ACCOUNT_REQUIRED_FEATURES = ["Browser synchronization", "Cloud bookmarks", "Cloud settings", "Cloud browsing preferences", "Extension wishlist", "Account profile", "Cross-device synchronization"];
