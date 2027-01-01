// How much of Cloudflare's share of a day is used. Counting every request would itself write a row for each. So one in
// twenty is written down, for twenty: over a day that is close enough, and it costs a twentieth.
export const FREE = { requests: 100_000, written: 100_000, read: 5_000_000 };
const ONE_IN = 20;

export class Usage {
  constructor(h) { this.h = h; }
  today = () => new Date().toISOString().slice(0, 10); // the share begins again at midnight, universal time
  /** One request (or message) by this device (0: not a device), which wrote and read this many rows. */
  count(device, { requests = 1, written = 0, read = 0 }) {
    if (Math.random() * ONE_IN >= 1) return;
    const day = this.today();
    this.h.run('INSERT INTO usage (day, device, requests, written, read) VALUES (?, ?, ?, ?, ?) ON CONFLICT (day, device) DO UPDATE SET requests = requests + excluded.requests, written = written + excluded.written, read = read + excluded.read',
      day, device, requests * ONE_IN, written * ONE_IN, read * ONE_IN);
    const most = this.percent(this.of(day)), told = this.h.setting('told', {});
    if (most >= 80 && told.tight !== day) { this.h.set('told', { ...told, tight: day }); this.h.outside.notify({ say: ['tight', Math.round(most)] }); }
  }
  of(day) { return this.h.one('SELECT coalesce(sum(requests), 0) AS requests, coalesce(sum(written), 0) AS written, coalesce(sum(read), 0) AS read FROM usage WHERE day = ?', day); }
  percent(u) { return Math.max(...Object.entries(FREE).map(([k, v]) => (u[k] / v) * 100)); }
  view() {
    const days = this.h.all('SELECT day, sum(requests) AS requests, sum(written) AS written, sum(read) AS read FROM usage GROUP BY day ORDER BY day DESC LIMIT 14');
    const day = this.today(), most = this.h.all('SELECT device, requests, written, read FROM usage WHERE day = ? ORDER BY written + requests DESC LIMIT 10', day);
    return { free: FREE, today: this.of(day), days, most: most.map((m) => ({ ...m, device: this.h.devices.id(m.device), name: this.h.devices.name(m.device) })), size: this.h.sql.databaseSize };
  }
}

/** When the share is used up, Cloudflare refuses with a message like this. */
export const isQuota = (e) => /Exceeded allowed .* (free tier|Free plan)|daily (request )?limit/i.test(String(e?.message ?? e));
/** Seconds until it is likely back: midnight universal time, and a little more (it has come back late). */
export const untilReset = (now = Date.now()) => Math.ceil(((Math.floor(now / 86_400_000) + 1) * 86_400_000 + 30 * 60_000 - now) / 1000);
