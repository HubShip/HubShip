// Things that are not done while somebody waits for an answer: calls to the outside, notices on their way, tables to be kept,
// and taking away or changing many records. Each is written down first, so that it is not lost when this stops in between.
const WAITS = [0, 10, 60, 300, 1800, 7200]; // seconds before each try
export class Jobs {
  #busy = null;
  constructor(h) { this.h = h; }
  add(what, def) { this.h.run('INSERT INTO job (due, tries, what, def) VALUES (?, 0, ?, ?)', Date.now(), what, JSON.stringify(def)); this.h.arm(Date.now() + 60_000); this.h.ctx.waitUntil(this.work().then((due) => this.h.arm(due))); }
  /** Does what is due. Returns when to look again. */
  async work() {
    while (this.#busy) await this.#busy;
    let done; this.#busy = new Promise((r) => { done = r; });
    try {
      for (let i = 0; i < 50; i++) {
        const j = this.h.one('SELECT * FROM job WHERE due <= ? ORDER BY due, id LIMIT 1', Date.now()); if (!j) break;
        const def = JSON.parse(j.def), later = (s) => this.h.run('UPDATE job SET due = ?, tries = tries + 1 WHERE id = ?', Date.now() + s * 1000, j.id);
        this.h.run('UPDATE job SET due = ? WHERE id = ?', Date.now() + 60_000, j.id); // if this stops in the middle, it is taken up again
        let end = true;
        try {
          if (j.what === 'clear' || j.what === 'fix') { if (!(j.what === 'fix' ? this.h.fixes.work(def) : this.h.data.clear(def))) { this.h.run('UPDATE job SET due = ? WHERE id = ?', Date.now(), j.id); await new Promise((r) => setTimeout(r, 0)); continue; } }
          else if (j.what === 'report') this.h.automations.called(def.automation, 0, { file: await this.h.reports.keep(def) });
          else if (j.what === 'deliver') this.h.outside.delivered(def, await this.h.outside.deliver(def));
          else if (j.what === 'call') this.h.automations.called(def.automation, def.device, { host: new URL(def.url).host, ...(await this.h.outside.call(def)) }, def);
        } catch (e) {
          if (j.tries + 1 < WAITS.length) { later(WAITS[j.tries + 1]); end = false; } else if (j.what === 'call') this.h.automations.called(def.automation, def.device, { host: new URL(def.url).host, error: e.message }); else if (j.what === 'report') this.h.automations.called(def.automation, 0, { file: null, error: e.message }); else if (j.what === 'deliver') this.h.outside.delivered(def, { error: e.code ?? e.message }); else console.error('job', j.what, e.message);
        }
        if (end) this.h.run('DELETE FROM job WHERE id = ?', j.id);
      }
    } finally { this.#busy = null; done(); }
    return this.h.one('SELECT min(due) AS due FROM job')?.due ?? Infinity;
  }
}
