// What is collected: channels, records, fields. One sending is one record, and one row.
import * as clock from './time.js';
import { calc, fits } from './rules.js';

export class Bad extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
const plain = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const LOOK = 100, PAGE = 1000, SCAN = 20_000, HEAVY = 1_000_000; // what one answer holds, and how much one request looks through

export class Data {
  #channels = null; #fields = new Map(); #senders = new Map(); #newest = new Map(); // the last two: what would otherwise be looked up at every record, kept while this stays in memory
  constructor(h) { this.h = h; }
  forget() { this.#channels = null; this.#fields.clear(); this.#senders.clear(); this.#newest.clear(); }

  // ---- channels and fields ----
  get channels() { return (this.#channels ??= new Map(this.h.all('SELECT id, name, created, process FROM channel').map((c) => [c.name, { ...c, process: JSON.parse(c.process ?? '[]') }]))); }
  channel(name) { const c = this.channels.get(name); if (!c) throw new Bad('no such channel', 404); return c; }
  make(name) {
    if (typeof name !== 'string' || !name.trim() || name.length > 200 || /[\u0000-\u001f/]/.test(name)) throw new Bad('not a name for a channel');
    if (!this.channels.has(name)) { this.h.run('INSERT INTO channel (name, created) VALUES (?, ?)', name, Date.now()); this.#channels = null; this.h.tell({ channels: true }); }
    return this.channels.get(name);
  }
  fields(c) {
    if (!this.#fields.has(c.id)) this.#fields.set(c.id, new Map(this.h.all('SELECT name, label, unit, hidden FROM field WHERE channel = ? ORDER BY created, name', c.id).map(({ hidden, ...f }) => [f.name, hidden ? { ...f, hidden: true } : f])));
    return this.#fields.get(c.id);
  }
  change(name, { fields, process, rename }) {
    const c = this.channel(name);
    for (const [f, { label, unit, hidden = this.fields(c).get(f)?.hidden }] of Object.entries(fields ?? {})) this.h.run('INSERT INTO field (channel, name, label, unit, created, hidden) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (channel, name) DO UPDATE SET label = excluded.label, unit = excluded.unit, hidden = excluded.hidden', c.id, f, label || null, unit || null, Date.now(), hidden ? 1 : null);
    if (process) { checkProcess(process); this.h.run('UPDATE channel SET process = ? WHERE id = ?', JSON.stringify(process), c.id); }
    if (rename) { if (this.channels.has(rename)) throw new Bad('there is such a channel already', 409); this.h.run('UPDATE channel SET name = ? WHERE id = ?', rename, c.id); }
    this.forget(); this.h.tell({ channels: true });
  }
  remove(name) {
    const c = this.channel(name);
    this.h.run('DELETE FROM channel WHERE id = ?', c.id); this.h.run('DELETE FROM field WHERE channel = ?', c.id);
    this.h.jobs.add('clear', { channel: c.id }); // the records go a part at a time
    this.forget(); this.h.tell({ channels: true });
  }
  list() {
    return [...this.channels.values()].sort((a, b) => a.name.localeCompare(b.name)).map((c) => {
      let last = null; for (const d of this.devicesIn(c.id)) { const t = this.last(c.id, d); if (t > (last ?? 0)) last = t; }
      return { name: c.name, fields: [...this.fields(c).values()], process: c.process, last };
    });
  }

  // ---- keeping ----
  /** Takes what was sent: one record as it is, or a list [{ time?, data }]. Returns what the answer should say besides "kept". */
  take(name, device, body, { depth = 0 } = {}) {
    const now = Date.now(), zone = this.h.zone; let guessed = false;
    const rows = (Array.isArray(body) ? body : [{ data: body }]).map((r) => {
      if (!plain(r) || !plain(r.data)) throw new Bad('not a record');
      if (r.time === undefined || r.time === null) return { data: r.data };
      const t = clock.read(r.time, zone); if (!t) throw new Bad('not a time');
      guessed ||= t.guessed; return { time: t.ms, data: r.data };
    });
    if (!this.channels.has(name) && this.h.setting('autoChannel', true) === false) throw new Bad('no such channel');
    const first = this.make(name), kept = [];
    this.h.ctx.storage.transactionSync(() => {
      for (const r of rows) {
        const [c, data] = this.#process(first, r.data, device); if (!c) continue;
        let time = r.time, again = false;
        if (time === undefined) time = this.#free(c.id, device, now); // two in one millisecond: both are kept, one a millisecond later
        else again = Boolean(this.h.one('SELECT 1 FROM record WHERE channel = ? AND device = ? AND time = ?', c.id, device, time));
        this.h.run('INSERT INTO record (channel, device, time, data) VALUES (?, ?, ?, ?) ON CONFLICT (channel, device, time) DO UPDATE SET data = excluded.data', c.id, device, time, JSON.stringify(data));
        const have = this.fields(c); // in the order they were sent: what comes first is shown first
        for (const f of Object.keys(data)) if (!have.has(f)) { this.h.run('INSERT OR IGNORE INTO field (channel, name, created) VALUES (?, ?, ?)', c.id, f, now + have.size); have.set(f, { name: f, label: null, unit: null }); }
        kept.push({ channel: c.name, device, time, data, again });
      }
    });
    if (kept.length) {
      for (const k of kept) { // what is kept in memory follows
        const id = this.channels.get(k.channel).id, key = `${id} ${device}`, known = this.#newest.get(key); this.#senders.get(id)?.add(device);
        if (k.again || k.time > now + 60_000) this.#newest.delete(key); else if (known) for (const [f, v] of Object.entries(k.data)) if (known.has(f) && v !== null && k.time >= (known.get(f)?.[0] ?? 0)) known.set(f, [k.time, v]);
      }
      this.h.tell({ records: kept.slice(-200).map((k) => ({ channel: k.channel, device: this.h.devices.id(device), time: k.time, data: k.data })) });
      this.h.devices.heard(device, now, Math.max(...kept.map((k) => k.time)));
      for (const k of kept) this.h.automations.arrived(k, depth);
    }
    return guessed ? { zone } : {};
  }
  #free(channel, device, now) {
    const last = this.h.one('SELECT max(time) AS t FROM record WHERE channel = ? AND device = ? AND time >= ?', channel, device, now)?.t;
    if (last === null || last === undefined) return now;
    for (let t = now; ; t++) if (t > last || !this.h.one('SELECT 1 FROM record WHERE channel = ? AND device = ? AND time = ?', channel, device, t)) return t;
  }
  /** What the owner set for this channel, done before it is kept: [channel, data], or [null] when it is thrown away. */
  #process(c, sent, device) {
    let data = sent, to = c;
    for (const p of c.process) {
      if (p.if && !fits(data[p.if.field], p.if)) continue;
      if (p.do === 'drop') return [null];
      if (p.do === 'channel') { to = this.make(p.to); continue; }
      data = { ...data };
      if (p.do === 'remove') delete data[p.field];
      if (p.do === 'rename' && p.field in data) { data[p.to] = data[p.field]; delete data[p.field]; }
      if (p.do === 'set') data[p.field] = p.value;
      if (p.do === 'calc') { const v = calc(p.is, data); if (v !== null) data[p.field] = v; }
      if (p.do === 'tags') data[p.field] = this.h.devices.tags(device).join(' ');
    }
    return [to, data];
  }

  // ---- reading ----
  /** The devices that ever sent to this channel, found by stepping from one to the next. */
  devicesIn(channel) {
    const out = []; let at = -1;
    for (;;) { const r = this.h.one('SELECT device FROM record WHERE channel = ? AND device > ? ORDER BY device LIMIT 1', channel, at); if (!r) return out; out.push(at = r.device); }
  }
  last(channel, device, until = 8.64e15) { return this.h.one('SELECT max(time) AS t FROM record WHERE channel = ? AND device = ? AND time <= ?', channel, device, until)?.t ?? null; }
  lastRecord(name, device) {
    const c = this.channels.get(name); if (!c) return null;
    const list = device === undefined || device === null ? this.devicesIn(c.id) : [device]; let best = null;
    for (const d of list) { const r = this.h.one('SELECT time, data FROM record WHERE channel = ? AND device = ? ORDER BY time DESC LIMIT 1', c.id, d); if (r && r.time > (best?.time ?? 0)) best = { channel: name, device: d, time: r.time, data: JSON.parse(r.data) }; }
    return best;
  }
  /** Records of a period in order of time, one after another. Each device is a stream of its own, already in order, and the streams
   *  are laid into each other: only what is taken is read. */
  *read(c, { from, to, devices, where = [], newest = false, after = null }) {
    const list = this.devicesIn(c.id).filter((d) => !devices || devices.includes(d)), dir = newest ? 'DESC' : 'ASC', sign = newest ? -1 : 1;
    const before = (a, b) => sign * (a.time - b.time) || sign * (a.device - b.device);
    const streams = list.map((d) => ({ device: d, rows: this.h.sql.exec(`SELECT time, data FROM record WHERE channel = ${Number(c.id)} AND device = ${Number(d)} AND time >= ? AND time < ? ORDER BY time ${dir}`,
      after && !newest ? Math.max(from, after.time + (d <= after.device ? 1 : 0)) : from, after && newest ? Math.min(to, after.time + (d < after.device ? 1 : 0)) : to) }));
    const step = (s) => { const n = s.rows.next(); s.now = n.done ? null : { time: n.value.time, device: s.device, text: n.value.data }; };
    for (const s of streams) step(s);
    for (;;) {
      let best = null; for (const s of streams) if (s.now && (!best || before(s.now, best.now) < 0)) best = s;
      if (!best) return;
      const r = best.now; step(best);
      const data = JSON.parse(r.text);
      yield { time: r.time, device: r.device, data, size: r.text.length, fits: where.every((w) => fits(data[w.field], w)) };
    }
  }
  /** One page: { records, after } — after: where the next one begins, or null. */
  page(c, q, limit = PAGE) {
    const records = []; let seen = 0, size = 0, at = null;
    for (const r of this.read(c, q)) {
      if (records.length >= limit || seen >= SCAN || size > HEAVY) return { records, after: at };
      seen++; at = { time: r.time, device: r.device };
      if (r.fits) { records.push({ time: r.time, device: r.device, data: r.data }); size += r.size; }
    }
    return { records, after: null };
  }
  /** For a graph: each field that holds numbers, a line for each device. Many points become steps with their average, lowest, highest. */
  graph(c, q, only = null) {
    const lines = new Map(), width = Math.max(1, Math.ceil((q.to - q.from) / 360)), named = this.fields(c); let count = 0;
    for (const r of this.read(c, q)) if (r.fits) {
      count++;
      for (const [f, v0] of Object.entries(r.data)) {
        const v = typeof v0 === 'boolean' ? Number(v0) : v0; if (typeof v !== 'number' || (only ? !only.includes(f) : named.get(f)?.hidden)) continue; // a hidden one is drawn only where it is asked for by its name
        const key = f + '\u0000' + r.device; let l = lines.get(key); if (!l) lines.set(key, l = { field: f, device: r.device, raw: [], steps: new Map() });
        if (l.raw) { l.raw.push([r.time, v]); if (l.raw.length > 720) l.raw = null; }
        const b = Math.floor((r.time - q.from) / width), s = l.steps.get(b); if (!s) l.steps.set(b, [1, v, v, v]); else { s[0]++; s[1] += v; if (v < s[2]) s[2] = v; if (v > s[3]) s[3] = v; }
      }
    }
    return { count, lines: [...lines.values()].map((l) => ({ field: l.field, device: this.h.devices.id(l.device), points: l.raw ?? [...l.steps].map(([b, s]) => [q.from + (b + 0.5) * width, s[1] / s[0], s[2], s[3]]) })) };
  }
  csv(c, q) {
    const fields = [...this.fields(c).keys()], it = this.read(c, q), zone = this.h.zone, h = this.h, text = new TextEncoder();
    // What a stranger sent must not become a formula in a spreadsheet.
    const cell = (v) => { let s = v === undefined || v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); if (typeof v === 'string' && /^[=+\-@\t]/.test(s) && Number.isNaN(Number(s))) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
    let head = true;
    return new ReadableStream({ pull(ctl) {
      let out = head ? '\uFEFF' + ['time', 'device', ...fields].map(cell).join(',') + '\r\n' : ''; head = false;
      for (let i = 0; i < 2000; i++) { const n = it.next(); if (n.done) { if (out) ctl.enqueue(text.encode(out)); ctl.close(); return; } const r = n.value; if (r.fits) out += [clock.show(r.time, zone), h.devices.name(r.device) ?? '', ...fields.map((f) => r.data[f])].map(cell).join(',') + '\r\n'; }
      ctl.enqueue(text.encode(out));
    } });
  }

  // ---- put together, taken away ----
  /** One record for each device that sent in the last whole hour or day: { channel, every, fields: [names], how: ['avg', …], into }. */
  sum({ channel, every = 'day', fields, how = ['avg', 'max', 'min'], into, by }, at, depth) {
    const c = this.channels.get(channel); if (!c) throw new Bad('no such channel', 404);
    const [from, to] = clock.before(every, at, this.h.zone), all = new Map(), tags = new Map(), groups = (d) => (!by ? [d] : by === 'all' ? ['all'] : tags.get(d) ?? tags.set(d, by.tags.filter((t) => this.h.devices.tags(d).includes(t))).get(d));
    for (const r of this.read(c, { from, to })) for (const [f, v] of Object.entries(r.data)) {
      if (typeof v !== 'number' || (fields?.length && !fields.includes(f))) continue;
      for (const g of groups(r.device)) {
        const d = all.get(g) ?? all.set(g, new Map()).get(g), s = d.get(f);
        if (!s) d.set(f, { count: 1, sum: v, min: v, max: v, first: v, last: v }); else { s.count++; s.sum += v; s.min = Math.min(s.min, v); s.max = Math.max(s.max, v); s.last = v; }
      }
    }
    const one = (s, k) => (k === 'avg' ? Number((s.sum / s.count).toPrecision(12)) : s[k]);
    if (by) { // one record: for all together, or with a field for each tag
      const data = {}; for (const [g, fs] of all) for (const [f, s] of fs) for (const k of how) data[by === 'all' ? `${f}_${k}` : how.length === 1 && fields?.length === 1 ? g : `${g}_${f}_${k}`] = one(s, k);
      if (all.size) this.take(into, 0, [{ time: clock.show(from, this.h.zone), data }], { depth }); return all.size ? 1 : 0;
    }
    for (const [device, fs] of all) {
      const data = {}; for (const [f, s] of fs) for (const k of how) data[`${f}_${k}`] = one(s, k);
      this.take(into, device, [{ time: clock.show(from, this.h.zone), data }], { depth });
    }
    return all.size;
  }
  /** Average, lowest, highest, last of each field over some time, for a notification. */
  over(channel, hours, device) {
    const c = this.channels.get(channel), out = {}; if (!c) return out;
    for (const r of this.read(c, { from: Date.now() - hours * 3_600_000, to: 8.64e15, ...(device ? { devices: [device] } : {}) })) for (const [f, v] of Object.entries(r.data)) {
      const s = out[f]; if (typeof v !== 'number') { out[f] = { last: v }; continue; }
      if (!s || s.n === undefined) out[f] = { n: 1, sum: v, min: v, max: v, last: v }; else { s.n++; s.sum += v; s.min = Math.min(s.min, v); s.max = Math.max(s.max, v); s.last = v; }
    }
    return Object.fromEntries(Object.entries(out).flatMap(([f, s]) => [[`${f}.last`, s.last], ...(s.n ? [[`${f}.min`, s.min], [`${f}.max`, s.max], [`${f}.avg`, Number((s.sum / s.n).toFixed(2))]] : [])]));
  }
  /** One value out of those of some devices: the newest of each (within: none older than so many minutes), or all of a period.
   *  how: max, min, avg, sum, count, or last (the newest of all). undefined when there is none. */
  look({ channel, field, of, within, period, how = 'last' }) {
    const c = this.channels.get(channel), now = Date.now(), list = []; if (c) {
      const only = of === undefined || of === 'all' ? null : this.h.devices.whom(of);
      if (period) { for (const r of this.read(c, { ...clock.span(period, now, this.h.zone), ...(only ? { devices: only } : {}) })) if (r.data[field] !== undefined && r.data[field] !== null) list.push([r.time, r.data[field]]); }
      else for (const d of this.#senders.get(c.id) ?? this.#senders.set(c.id, new Set(this.devicesIn(c.id))).get(c.id)) {
        if (only ? !only.includes(d) : d && !this.h.one('SELECT 1 FROM device WHERE id = ?', d)) continue; // one that was deleted says nothing about now
        const key = `${c.id} ${d}`, known = this.#newest.get(key) ?? this.#newest.set(key, new Map()).get(key);
        if (!known.has(field)) {
          let n = 0, is = null; for (const r of this.h.sql.exec('SELECT time, data FROM record WHERE channel = ? AND device = ? AND time <= ? ORDER BY time DESC', c.id, d, now + 60_000)) {
            const v = JSON.parse(r.data)[field]; if (v !== undefined && v !== null) { is = [r.time, v]; break; } if (++n >= LOOK) break; // not in every record: a few further back
          }
          known.set(field, is);
        }
        const is = known.get(field); if (is && (!within || is[0] >= now - within * 60_000)) list.push(is);
      }
    }
    return together(list, how);
  }
  /** Takes old records away, a part at a time. Returns true when there is nothing left to take. */
  clear({ channel, before: to = 8.64e15 }) {
    this.#senders.delete(channel); this.#newest.clear();
    for (const d of this.devicesIn(channel)) {
      const n = this.h.sql.exec('DELETE FROM record WHERE channel = ?1 AND device = ?2 AND time IN (SELECT time FROM record WHERE channel = ?1 AND device = ?2 AND time < ?3 ORDER BY time LIMIT 10000)', channel, d, to).rowsWritten;
      if (n > 0) return false;
    }
    return true;
  }
}

function checkProcess(list) {
  if (!Array.isArray(list)) throw new Bad('not a list');
  for (const p of list) {
    if (!plain(p) || !['drop', 'channel', 'remove', 'rename', 'set', 'calc', 'tags'].includes(p.do)) throw new Bad('not something that can be done on arrival');
    if (['remove', 'rename', 'set', 'calc', 'tags'].includes(p.do) && !p.field) throw new Bad('a field is missing');
    if (['rename', 'channel'].includes(p.do) && !p.to) throw new Bad('a name is missing');
    if (p.do === 'calc') calc(p.is, {}, true);
  }
}

/** [[time, value], …] → one value. Yes and no: the highest is "is any of them?", the lowest "are all of them?". */
export function together(list, how) {
  if (how === 'count') return list.length;
  if (how === 'last') return list.reduce((a, b) => (!a || b[0] >= a[0] ? b : a), null)?.[1];
  const all = list.map((x) => x[1]), n = all.map((v) => (typeof v === 'number' ? v : typeof v === 'boolean' ? Number(v) : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null)).filter((v) => v !== null); if (!n.length) return undefined;
  const v = how === 'max' ? n.reduce((a, b) => Math.max(a, b)) : how === 'min' ? n.reduce((a, b) => Math.min(a, b)) : n.reduce((a, b) => a + b, 0) / (how === 'avg' ? n.length : 1);
  return ['max', 'min'].includes(how) && all.every((x) => typeof x === 'boolean') ? Boolean(v) : Number(v.toPrecision(12));
}
