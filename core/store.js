// Namespaced localStorage store. Never stores plaintext passwords (see accounts/mock-auth.js).
import { STORAGE_KEY, DEFAULT_SETTINGS, mergeSettings } from "./config.js";
const read = (k, fb) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fb; } catch { return fb; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
export const store = {
  getSettings() { return mergeSettings(read(STORAGE_KEY, {})); },
  saveSettings(s) { write(STORAGE_KEY, s); },
  patchSettings(p) { const s = { ...this.getSettings(), ...p }; this.saveSettings(s); return s; },
  get(key, fb) { return read("heltava.v0.1." + key, fb); },
  set(key, v) { write("heltava.v0.1." + key, v); },
  resetSetup() { const s = this.getSettings(); s.setupComplete = false; this.saveSettings(s); },
};
export { DEFAULT_SETTINGS };
