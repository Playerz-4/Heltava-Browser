// Download manager (0.1). Real file downloads are handled by Gecko in production.
// Here transfers are SIMULATED (labelled in UI) so pause/resume/cancel/state logic is genuinely testable.
export class DownloadManager {
  constructor(onChange) { this.items = []; this.onChange = onChange; this.seq = 0; }
  start(name, sizeMB = 24) {
    const d = { id: ++this.seq, name, size: sizeMB * 1024 * 1024, received: 0, status: "running", startedAt: Date.now() };
    this.items.unshift(d);
    d.timer = setInterval(() => {
      if (d.status !== "running") return;
      d.received = Math.min(d.size, d.received + d.size * (0.04 + Math.random() * 0.05));
      if (d.received >= d.size) { d.status = "complete"; clearInterval(d.timer); }
      this.onChange();
    }, 200);
    this.onChange(); return d;
  }
  pause(d) { d.status = "paused"; this.onChange(); }
  resume(d) { if (d.status === "paused") d.status = "running"; this.onChange(); }
  cancel(d) { d.status = "cancelled"; clearInterval(d.timer); this.onChange(); }
  remove(d) { clearInterval(d.timer); this.items = this.items.filter(x => x !== d); this.onChange(); }
}
export const fmtBytes = n => n < 1024 ? n + " B" : n < 1048576 ? (n/1024).toFixed(1)+" KB" : (n/1048576).toFixed(1)+" MB";
