// What the browsers keep. A page does not ask for the same values twice: it holds them day by day, and asks only for what
// it has not got. A day is handed out as its records, or, for a long period, in steps with their average, lowest and
// highest. What is written down here is only which days that are over were touched again.
import { random } from './bytes.js';
import { Bad } from './data.js';
import { fits } from './rules.js';
import { dayStart } from './time.js';
import { VERSION } from './version.js';
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const MUCH = 20_000, VERY_MUCH = 200_000, PART = 1000; // after so many records an answer ends with the day it is at, and the page asks for the rest

export class Days {
  #last = 0; #marked = new Set(); #cards = null;
  constructor(h) { this.h = h; }
  forget() { this.#marked.clear(); this.#cards = null; }
  /** A moment that is never given twice, so that "before" and "after" are always clear. */
  stamp() { return (this.#last = Math.max(Date.now(), this.#last + 1)); }
  /** What a browser holds is good for as long as this stays the same: for this person, this time zone, this version, and until a backup is put back. */
  good(who) { if (!this.h.setting('epoch')) this.renew(); return [this.h.setting('epoch'), who.id ?? '', who.role, this.h.zone, VERSION].join(' '); }
  renew() { this.h.set('epoch', random().slice(0, 12)); }

  // ---- days that are touched again ----
  /** A record came whose time is long past: whoever holds that day reads it again. Nothing is written for what comes in time. */
  late(channel, time, at) {
    if (time >= Date.now() - HOUR) return;
    const day = dayStart(time, this.h.zone), key = `${channel} ${day}`; if (this.#marked.has(key)) return;
    this.h.run('INSERT INTO late (channel, day, at) VALUES (?, ?, ?) ON CONFLICT (channel, day) DO UPDATE SET at = excluded.at', channel, day, at);
    if (!this.h.ctx.getWebSockets('screen').length) this.#marked.add(key); // nobody has looked since: one mark is enough for all that follow
  }
  /** Records before this moment were taken away. */
  cleared(channel, to) {
    const at = this.stamp(); this.h.run('UPDATE channel SET clearedTo = max(coalesce(clearedTo, 0), ?), clearedAt = ? WHERE id = ?', to, at, channel);
    const c = [...this.h.data.channels.values()].find((x) => x.id === channel); if (c) this.h.tell({ at, again: [{ channel: c.name, from: 0, to }], records: [] });
  }
  /** A page begins to listen. From this stamp on it hears everything. */
  listened() { this.#marked.clear(); return this.stamp(); }
  rezoned() { this.h.run('DELETE FROM late'); this.#marked.clear(); } // a day begins at another moment now; every browser begins anew

  // ---- the cards of the dashboard ----
  /** Each card with what it is about: of (the devices, or null: all), and the key under which a browser keeps it. */
  cards() {
    return (this.#cards ??= this.h.all('SELECT id, def FROM card ORDER BY id').map((x) => {
      const card = { id: x.id, ...JSON.parse(x.def) }, c = this.h.data.channels.get(card.channel), d = this.h.devices; if (!c) return card;
      let of = card.devices?.length ? card.devices.map((i) => (i === 'none' ? null : i)) : null;
      for (const t of card.tags ?? []) { const l = d.whom({ tag: t }).map(d.id); of = of ? of.filter((i) => l.includes(i)) : l; }
      const fields = [...this.h.data.fields(c).values()], groups = card.table?.across === 'tag' ? Object.fromEntries(this.h.data.devicesIn(c.id).filter(Boolean).map((n) => [d.id(n), d.tags(n)])) : undefined;
      return { ...card, ...(groups ? { groups } : {}), of, key: `${c.id}|${of ? of.join(',') : ''}`, known: fields.filter((f) => !f.hidden && (!card.fields?.length || card.fields.includes(f.name))) };
    }));
  }
  changed() { this.#cards = null; }
  /** Does something on the dashboard move with this device, or with the alerts? */
  moving({ device, going }) {
    return this.cards().some((c) => (c.alerts ? going : c.control && !going && (!device || (typeof c.control.to === 'string' ? ['all', device].includes(c.control.to) : this.h.devices.tags(this.h.devices.number(device)).includes(c.control.to.tag)))));
  }
  /** The cards as a page shows them. */
  shown() { return this.cards().map((c) => (c.control ? this.h.controls.shown(c) : c.alerts ? { ...c, going: this.h.automations.going(c.alerts.of) } : c)); }
  names(cards) {
    const out = {}; for (const c of new Set(cards.map((x) => this.h.data.channels.get(x.channel)).filter(Boolean))) for (const n of this.h.data.devicesIn(c.id)) if (n) out[this.h.devices.id(n)] = this.h.devices.name(n);
    return out;
  }
  /** Of a record, what somebody may see who sees the dashboard only. null: nothing. */
  seen(r) {
    const data = {}; for (const c of this.cards()) if (c.channel === r.channel && (!c.of || c.of.includes(r.device))) for (const f of c.known ?? []) if (['number', 'boolean'].includes(typeof r.data[f.name])) data[f.name] = r.data[f.name];
    return Object.keys(data).length ? { ...r, data } : null;
  }

  // ---- handing out ----
  /** asks: [{ card } or { channel, of, where }, kind: 'raw' | 15 | 60 | 1440 (minutes; 1440: the whole day, also one of 23 or 25 hours), days: [[day, when it was read, or 0], …]]. One line of JSON after another. */
  answer(who, { good, asks }) {
    if (!Array.isArray(asks)) throw new Bad('not a list');
    const list = asks.map((x) => this.#asked(who, x)), lines = this.#lines(list, good === this.good(who), this.good(who)), text = new TextEncoder(); this.#marked.clear();
    return new Response(new ReadableStream({ pull(ctl) { let out = ''; while (out.length < 64_000) { const n = lines.next(); if (n.done) { if (out) ctl.enqueue(text.encode(out)); ctl.close(); return; } out += n.value + '\n'; } ctl.enqueue(text.encode(out)); } }), { headers: { 'Content-Type': 'application/json; charset=utf-8' } }); // by this name Cloudflare packs it on the way
  }
  #asked(who, { card, channel, of, where = [], kind, days }) {
    let fields = null, long = false;
    if (who.role !== 'admin') { const x = this.cards().find((y) => y.id === Number(card)); if (!x) throw new Bad('not found', 404); ({ channel, of } = x); fields = (x.known ?? []).map((f) => f.name); where = []; long = Boolean(x.table); }
    if (kind !== 'raw' && ![15, 60, 1440].includes(kind)) throw new Bad('not a kind');
    if (!Array.isArray(days) || !days.every((d) => Array.isArray(d) && Number.isFinite(d[0]))) throw new Bad('not a list of days');
    const first = who.role === 'admin' ? -Infinity : Date.now() - (long ? 400 : 32) * DAY; // a graph shows thirty days at most, a table twelve months
    return { c: this.h.data.channel(channel), of: of ? of.map((i) => (i === null ? 0 : this.h.devices.number(i))) : null, where, fields, kind, days: days.filter((d) => d[0] > first).map(([day, have]) => [dayStart(day, this.h.zone), Number(have) || 0]) };
  }
  *#lines(list, same, good) {
    const at = this.stamp(), line = JSON.stringify; let read = 0, sent = 0;
    yield line({ at, good });
    for (const [a, { c, of, where, fields, kind, days }] of list.entries()) {
      if (!days.length) continue;
      const all = days.map((d) => d[0]), late = new Map(this.h.all('SELECT day, at FROM late WHERE channel = ? AND day BETWEEN ? AND ?', c.id, Math.min(...all), Math.max(...all)).map((x) => [x.day, x.at]));
      const { clearedTo, clearedAt } = this.h.one('SELECT clearedTo, clearedAt FROM channel WHERE id = ?', c.id) ?? {};
      for (const [d, have] of days) {
        if (sent >= MUCH || read >= VERY_MUCH) return yield line({ rest: true });
        const end = dayStart(d + 1.2 * DAY, this.h.zone), anew = !same || !have || have < (late.get(d) ?? 0) || (have < clearedAt && d < clearedTo);
        if (!anew && have >= end + HOUR) continue; // it was over when it was read, and nothing came since
        const from = anew || kind !== 'raw' ? d : Math.max(d, have - HOUR), steps = new Map(), count = {};
        let part = [];
        for (const { time, device: n, text } of this.h.data.records.all(c.id, of, from, end)) {
          const id = this.h.devices.id(n); read++;
          if (kind === 'raw') {
            let data = text; if (fields) { const x = JSON.parse(text); data = line(Object.fromEntries(fields.filter((f) => ['number', 'boolean'].includes(typeof x[f])).map((f) => [f, x[f]]))); }
            part.push(`[${time},${line(id)},${data}]`); sent++; if (part.length >= PART) { yield `{"a":${a},"d":${d},"r":[${part}]}`; part = []; }
            continue;
          }
          const x = JSON.parse(text); if (!where.every((w) => fits(x[w.field], w))) continue;
          count[id] = (count[id] ?? 0) + 1;
          for (const [f, v0] of Object.entries(x)) {
            const v = typeof v0 === 'boolean' ? Number(v0) : v0; if (typeof v !== 'number' || (fields && !fields.includes(f))) continue;
            const b = kind === 1440 ? 0 : Math.floor((time - d) / (kind * MIN)), k = `${n} ${b} ${f}`, s = steps.get(k); if (!s) steps.set(k, [id, f, b, 1, v, v, v, time - d]); else { s[3]++; s[4] += v; if (v < s[5]) s[5] = v; if (v > s[6]) s[6] = v; }
          }
        }
        if (kind === 'raw') yield `{"a":${a},"d":${d},"r":[${part}],"end":${from}}`; else { sent += steps.size; yield line({ a, d, s: [...steps.values()], count, end: d }); }
      }
    }
    yield line({ done: true });
  }
}
