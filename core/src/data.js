// What is collected: channels, records, fields. One sending is one record (where they are kept: records.js; how they are put right: fixes.js).
import * as clock from './time.js';
import { Records } from './records.js';
import { calc, fits } from './rules.js';
import { csvLine } from './sheet.js';

export class Bad extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
const plain = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const LOOK = 100, PAGE = 1000, SCAN = 20_000, PASSED = 50, HEAVY = 1_000_000; // what one answer holds, and how much one request looks through (a row with nothing of the devices asked for counts like 50 records)

export class Data {
  #channels = null; #fields = new Map(); #times = new Map(); #newest = new Map(); // the last two: what would otherwise be looked up at every record, kept while this stays in memory
  constructor(h) { this.h = h; this.records = new Records(h); }
  forget() { this.#channels = null; this.#fields.clear(); this.#times.clear(); this.#newest.clear(); }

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
    this.h.run('DELETE FROM late WHERE channel = ?', c.id); this.h.run('DELETE FROM channel WHERE id = ?', c.id); this.h.run('DELETE FROM field WHERE channel = ?', c.id);
    this.h.jobs.add('clear', { channel: c.id }); // the records go a part at a time
    this.forget(); this.h.tell({ channels: true });
  }
  /** A field that is hidden is nowhere to be seen: not on the screen, in no CSV, and not for a program that asks. It is kept all the same. */
  shown(c) { return [...this.fields(c).values()].filter((f) => !f.hidden); }
  #bare(c) { const l = [...this.fields(c).values()].filter((f) => f.hidden).map((f) => f.name); return (data) => { for (const f of l) delete data[f]; return data; }; }
  list() {
    return [...this.channels.values()].sort((a, b) => a.name.localeCompare(b.name)).map((c) => ({ id: c.id, name: c.name, fields: [...this.fields(c).values()], process: c.process, last: Object.values(this.times(c.id)).reduce((a, b) => Math.max(a, b), 0) || null }));
  }

  // ---- keeping ----
  /** Takes what was sent: one record as it is, or a list [{ time?, data }]. Returns what the answer should say besides "kept". */
  take(name, device, body, { depth = 0 } = {}) {
    const zone = this.h.zone; let guessed = false; if (!this.channels.has(name) && this.h.setting('autoChannel', true) === false) throw new Bad('no such channel');
    const rows = (Array.isArray(body) ? body : [{ data: body }]).map((r) => {
      if (!plain(r) || !plain(r.data)) throw new Bad('not a record');
      if (r.time === undefined || r.time === null) return { device, data: r.data };
      const t = clock.read(r.time, zone); if (!t) throw new Bad('not a time');
      guessed ||= t.guessed; return { device, time: t.ms, data: r.data };
    });
    this.keep(name, rows, depth); return guessed ? { zone } : {};
  }
  /** Records as they are, of one device or of many: [{ device, time?, data }]. What comes together is written together. depth: how many Automations
   *  are behind it; 0: the device sent it itself. */
  keep(name, rows, depth = 0) {
    const now = Date.now(), at = this.h.days.stamp(), first = this.make(name), kept = [], parts = new Map(); let added = false;
    this.h.ctx.storage.transactionSync(() => {
      for (const r of rows) {
        const { device } = r, [c, data] = this.#process(first, r.data, device); if (!c) continue;
        const have = this.fields(c); // in the order they were sent: what comes first is shown first
        for (const f of Object.keys(data)) if (!have.has(f)) { this.h.run('INSERT OR IGNORE INTO field (channel, name, created) VALUES (?, ?, ?)', c.id, f, now + have.size); have.set(f, { name: f, label: null, unit: null }); added = true; }
        const k = { channel: c.name, device, time: r.time, data }; kept.push(k); parts.has(c.id) ? parts.get(c.id).push(k) : parts.set(c.id, [k]);
      }
      for (const [id, list] of parts) for (const [i, x] of this.records.put(id, list.map((k) => ({ device: k.device, time: k.time, text: JSON.stringify(k.data) })), now).entries()) Object.assign(list[i], x);
    });
    if (kept.length) {
      for (const k of kept) { // what is kept in memory follows
        const { device } = k, id = this.channels.get(k.channel).id, key = `${id} ${device}`, known = this.#newest.get(key), times = this.#times.get(id); if (times && !(times[device] >= k.time)) times[device] = k.time; this.h.days.late(id, k.time, at);
        if (k.again || k.time > now + 60_000) this.#newest.delete(key); else if (known) for (const [f, v] of Object.entries(k.data)) if (known.has(f) && v !== null && k.time >= (known.get(f)?.[0] ?? 0)) known.set(f, [k.time, v]);
      }
      if (added) this.h.tell({ channels: true });
      const more = new Map(); for (const k of kept.slice(0, -200)) { const m = more.get(k.channel) ?? more.set(k.channel, { channel: k.channel, from: k.time, to: k.time }).get(k.channel); m.from = Math.min(m.from, k.time); m.to = Math.max(m.to, k.time); } // too many for one message: the pages ask for those
      this.h.tell({ at, ...(more.size ? { again: [...more.values()] } : {}), records: kept.slice(-200).map((k) => ({ channel: k.channel, device: this.h.devices.id(k.device), name: this.h.devices.name(k.device), time: k.time, data: k.data, ...(k.again ? { again: true } : {}) })) });
      if (!depth) this.h.devices.heard(kept[0].device, now, kept.reduce((a, k) => Math.max(a, k.time), 0)); // what an Automation writes is no sign of life
      for (const k of kept) this.h.automations.arrived(k, depth);
    }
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

  /** Records of this channel were changed: what was known of them by heart is looked up again. */
  changed(channel) { this.#times.delete(channel); this.#newest.clear(); }

  // ---- reading ----
  /** When each device sent to this channel last: { device: time }. */
  times(channel) { return this.#times.get(channel) ?? this.#times.set(channel, this.records.newest(channel)).get(channel); }
  devicesIn(channel) { return Object.keys(this.times(channel)).map(Number); }
  last(channel, device, until = Infinity) { const t = this.times(channel)[device]; return t === undefined ? null : t <= until ? t : this.records.last(channel, device, until); }
  /** The newest record of each device, the newest of all first: { time, device, text }. since: none older. */
  *latest(channel, since = -Infinity) {
    const held = {}; for (const [d, t] of Object.entries(this.times(channel)).sort((a, b) => b[1] - a[1])) { if (t <= since) return; const r = this.records.back(channel, Number(d), undefined, held).next().value; if (r) yield r; }
  }
  lastRecord(name, device) {
    const c = this.channels.get(name); if (!c) return null;
    const r = (device === undefined || device === null ? this.latest(c.id) : this.records.back(c.id, device)).next().value;
    return r ? { channel: name, device: r.device, time: r.time, data: JSON.parse(r.text) } : null;
  }
  /** Records of a period in order of time, one after another: only what is taken is read. out: for somebody to see: without the fields that are
   *  hidden, and with { passed } where nothing of these devices was found for a while. */
  *read(c, { from, to, devices, where = [], after = null }, out = false) {
    const bare = out ? this.#bare(c) : (x) => x;
    for (const { time, device, text } of this.records.all(c.id, devices ?? null, from, to, after, out)) {
      if (text === null) { yield { time, device, passed: true }; continue; }
      const data = bare(JSON.parse(text)); yield { time, device, data, size: text.length, fits: where.every((w) => fits(data[w.field], w)) };
    }
  }
  /** One page: { records, after } — after: where the next one begins, or null. */
  page(c, q, limit = PAGE) {
    const records = []; let seen = 0, size = 0, at = null;
    for (const r of this.read(c, q, true)) {
      if (records.length >= limit || seen >= SCAN || size > HEAVY) return { records, after: at };
      seen += r.passed ? PASSED : 1; at = { time: r.time, device: r.device };
      if (r.fits) { records.push({ time: r.time, device: r.device, data: r.data }); size += r.size; }
    }
    return { records, after: null };
  }
  csv(c, q) {
    const fields = this.shown(c).map((f) => f.name), it = this.read(c, q, true), zone = this.h.zone, h = this.h, text = new TextEncoder();
    let head = true;
    return new ReadableStream({ pull(ctl) {
      let out = head ? '\uFEFF' + csvLine(['time', 'device', ...fields]) : ''; head = false;
      for (let i = 0; i < 2000; i++) { const n = it.next(); if (n.done) { if (out) ctl.enqueue(text.encode(out)); ctl.close(); return; } const r = n.value; if (r.passed) { i += PASSED; continue; } if (r.fits) out += csvLine([clock.show(r.time, zone), h.devices.name(r.device) ?? '', ...fields.map((f) => r.data[f])]); }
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
      if (all.size) this.keep(into, [{ device: 0, time: from, data }], depth); return all.size ? 1 : 0;
    }
    if (all.size) this.keep(into, [...all].map(([device, fs]) => ({ device, time: from, data: Object.fromEntries([...fs].flatMap(([f, s]) => how.map((k) => [`${f}_${k}`, one(s, k)]))) })), depth); // one row, or two, whatever the number of devices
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
      else { const held = {}; for (const d of Object.entries(this.times(c.id)).sort((a, b) => b[1] - a[1]).map((x) => Number(x[0]))) { // the one that sent last first: they share the rows they are in
        if (only ? !only.includes(d) : d && !this.h.one('SELECT 1 FROM device WHERE id = ?', d)) continue; // one that was deleted says nothing about now
        const key = `${c.id} ${d}`, known = this.#newest.get(key) ?? this.#newest.set(key, new Map()).get(key);
        if (!known.has(field)) {
          let n = 0, is = null; for (const { time, text } of this.records.back(c.id, d, now + 60_000, held, 10)) {
            const v = JSON.parse(text)[field]; if (v !== undefined && v !== null) { is = [time, v]; break; } if (++n >= LOOK) break; // not in every record: a few further back
          }
          known.set(field, is);
        }
        const is = known.get(field); if (is && (!within || is[0] >= now - within * 60_000)) list.push(is);
      } }
    }
    return together(list, how);
  }
  /** Takes old records away, a part at a time. Returns true when there is nothing left to take. */
  clear({ channel, before: to = 8.64e15 }) {
    this.changed(channel);
    const { n, done } = this.records.clear(channel, to); if (n) this.h.days.cleared(channel, to); if (done) this.h.fixes.clear(channel, to);
    return done;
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
