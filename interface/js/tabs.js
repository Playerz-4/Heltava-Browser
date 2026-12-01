// Tab manager: multiple tabs, close, duplicate, pin, reorder (HTML5 drag), per-tab accent colour.
// Production mapping: Gecko tabbrowser (browser/components/tabbrowser). Prototype tabs host iframes/internal pages.
let seq = 0;
export class Tab {
  constructor(url, title = "New Tab") {
    this.id = ++seq; this.url = url; this.title = title; this.pinned = false; this.group = null; // { name, color } | null
    this.color = null; // custom tab colour (null = accent)
    this.history = [url]; this.hIndex = 0; this.favicon = "○";
  }
  get canBack() { return this.hIndex > 0; }
  get canForward() { return this.hIndex < this.history.length - 1; }
  navigate(url) { this.history = this.history.slice(0, this.hIndex + 1); this.history.push(url); this.hIndex++; this.url = url; }
  back() { if (this.canBack) { this.hIndex--; this.url = this.history[this.hIndex]; } return this.url; }
  forward() { if (this.canForward) { this.hIndex++; this.url = this.history[this.hIndex]; } return this.url; }
}
export class TabManager {
  constructor() { this.tabs = []; this.activeId = null; this.listeners = []; }
  on(fn) { this.listeners.push(fn); }
  emit() { this.listeners.forEach(f => f()); }
  get active() { return this.tabs.find(t => t.id === this.activeId) || this.tabs[0]; }
  add(url = "heltava://home", { activate = true, title } = {}) {
    const t = new Tab(url, title); this.tabs.push(t);
    if (activate) this.activeId = t.id; this.emit(); return t;
  }
  close(id) {
    const i = this.tabs.findIndex(t => t.id === id); if (i < 0) return;
    const wasActive = this.activeId === id; this.tabs.splice(i, 1);
    if (!this.tabs.length) this.add();
    else if (wasActive) this.activeId = this.tabs[Math.max(0, i - 1)].id;
    this.emit();
  }
  duplicate(id) { const s = this.tabs.find(t => t.id === id); if (!s) return; const t = this.add(s.url, { title: s.title }); t.history = [...s.history]; t.hIndex = s.hIndex; t.color = s.color; this.emit(); return t; }
  togglePin(id) { const t = this.tabs.find(t => t.id === id); if (t) { t.pinned = !t.pinned; this.sortPinned(); this.emit(); } }
  sortPinned() { this.tabs = [...this.tabs.filter(t => t.pinned), ...this.tabs.filter(t => !t.pinned)]; }
  move(fromId, toId) {
    const from = this.tabs.findIndex(t => t.id === fromId), to = this.tabs.findIndex(t => t.id === toId);
    if (from < 0 || to < 0) return; const [t] = this.tabs.splice(from, 1); this.tabs.splice(to, 0, t); this.sortStablePinned(t); this.emit();
  }
  sortStablePinned(moved) { /* keep pinned group first without reordering others */ const p = this.tabs.filter(t=>t.pinned), u = this.tabs.filter(t=>!t.pinned); this.tabs = [...p, ...u]; }
  activate(id) { this.activeId = id; this.emit(); }
  setGroup(id, group) { const t = this.tabs.find(t => t.id === id); if (t) { t.group = group; this.emit(); } }
  groups() { return [...new Map(this.tabs.filter(t => t.group).map(t => [t.group.name, t.group])).values()]; }
}
export const TAB_COLORS = ["#4f8cff","#2ea043","#d29922","#f85149","#bc8cff","#39c5cf"];
