// Putting right what was kept: a value that is wrong is changed itself, so that whatever looks at it afterwards (a graph, a
// CSV, an Automation) sees the right one, and nobody has to know about exceptions. What was there before is written down:
// when, who, what, and the values themselves, so that it can be put back. What was done because of the wrong value, a
// notification or a device that moved, is not done again.
//   { from, to, of?, where?, do, field, value }   do: 'set' | 'empty' | '+' | '-' | '*' | '/' (with a field) | 'remove' (the whole record)
//   { time, device, do, field, value }            one record. Only here 'set' also fills in what was not there
import { Bad } from './data.js';
import { fits, OPS } from './rules.js';
import { dayStart, read } from './time.js';
const DO = { '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b }, KINDS = ['set', 'empty', 'remove', ...Object.keys(DO)];
const PIECE = 400_000; // characters of earlier values in one row: a row holds 2 MB at most
const plain = (x) => x !== null && typeof x === 'object' && !Array.isArray(x), key = (r) => `${r.time},${r.device}`;
const lines = (text) => text.split('\n').map((l) => { const c = l.indexOf(','), b = l.indexOf('{'); return { time: Number(l.slice(0, c)), device: Number(l.slice(c + 1, b)), text: l.slice(b) }; });

export class Fixes {
  #told = null; // what the last change was about, for the page that asked for it
  constructor(h) { this.h = h; }
  #moment(v) { const t = Number.isFinite(v) ? { ms: v } : read(v, this.h.zone); if (!t) throw new Bad('not a time'); return t.ms; }
  #read(c, x) {
    const one = x.time !== undefined, { do: what, field } = x, number = (i) => (i === null ? 0 : this.h.devices.number(i) ?? this.h.devices.get(i).id); if (!KINDS.includes(what)) throw new Bad('say what to do');
    const from = this.#moment(one ? x.time : x.from), to = one ? from + 1 : this.#moment(x.to); if (!(from < to)) throw new Bad('a period has a beginning and an end');
    if (what !== 'remove' && !this.h.data.fields(c).has(field)) throw new Bad('no such field');
    if (what === 'set' && (x.value === undefined || x.value === null)) throw new Bad('a value is missing');
    if (what in DO && (!Number.isFinite(x.value) || (what === '/' && x.value === 0))) throw new Bad('not a number to calculate with');
    const where = x.where ?? []; if (!Array.isArray(where) || !where.every((w) => plain(w) && w.field && OPS.includes(w.op))) throw new Bad('a condition is a field, a comparison and a value');
    const of = one ? [number(x.device ?? null)] : x.of ? x.of.map(number) : null;
    return { do: what, ...(what === 'remove' ? {} : { field }), ...(what === 'set' || what in DO ? { value: x.value } : {}), from, to, ...(of ? { of } : {}), ...(where.length ? { where } : {}), ...(one ? { one } : {}) };
  }
  #going(c) { if (this.h.one('SELECT 1 FROM fix WHERE channel = ? AND next IS NOT NULL', c.id)) throw new Bad('another correction of this channel is still going on', 409); }

  /** Does it, a part at a time. Returns { id, n: how many records changed so far, at, from, to: for the page, going: there is more }. */
  make(name, x, who) {
    const c = this.h.data.channel(name), def = this.#read(c, x); this.#going(c);
    return this.h.ctx.storage.transactionSync(() => {
      const r = this.#part(c, def, def.from); if (!r.n && r.next === null) return { id: null, n: 0, at: this.h.days.stamp(), from: 0, to: 0 };
      if (def.one) { const [b] = lines(r.was[0]); def.was = JSON.parse(b.text)[def.field]; }
      const { id } = this.h.one('INSERT INTO fix (channel, at, who, def, n, first, last, next) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id', c.id, Date.now(), who ?? null, JSON.stringify(def), r.n, r.first, r.last, r.next);
      this.#write(id, 0, r.was); this.h.log(who, 'values corrected', { channel: c.name }); if (r.next !== null) this.h.jobs.add('fix', { id });
      return { id, n: r.n, ...this.#told, ...(r.next !== null ? { going: true } : {}) };
    });
  }
  #write(id, n, was) { for (const [i, text] of was.entries()) this.h.run('INSERT INTO was (fix, n, data) VALUES (?, ?, ?)', id, n + i, text); }
  /** Changes the records from a time on, as many as one part holds: { n, first, last, was: earlier values as rows, next: where to go on, or null }. */
  #part(c, def, from) {
    const was = [''], f = def.field, out = { n: 0, first: null, last: null, was };
    const keep = (r, text) => { const l = `${r.time},${r.device}${text}`, i = was.length - 1; if (was[i].length + l.length > PIECE && was[i]) was.push(l); else was[i] += (was[i] ? '\n' : '') + l; };
    const next = this.#revise(c, def.of ?? null, from, def.to, (r) => {
      const data = JSON.parse(r.text); if (def.where && !def.where.every((w) => fits(data[w.field], w))) return r.text;
      const has = f in data, v = data[f]; let now = null;
      if (def.do !== 'remove') {
        if (!has && !(def.one && def.do === 'set')) return r.text;
        if (def.do === 'empty') delete data[f]; else if (def.do === 'set') data[f] = def.value;
        else { const x = typeof v === 'number' ? Number(DO[def.do](v, def.value).toPrecision(12)) : NaN; if (!Number.isFinite(x)) return r.text; data[f] = x; }
        now = JSON.stringify(data); if (now === r.text) return now;
      }
      keep(r, def.do === 'remove' ? r.text : JSON.stringify(has ? { [f]: v } : {})); out.n++; out.first = Math.min(out.first ?? r.time, r.time); out.last = Math.max(out.last ?? r.time, r.time); return now;
    });
    return { ...out, was: out.n ? was : [], next };
  }
  /** What the records are rewritten with, and then everybody who holds them is told. */
  #revise(c, devices, from, to, as, most) {
    const days = new Map(), zone = this.h.zone; let first = Infinity, last = -Infinity;
    const next = this.h.data.records.revise(c.id, devices, from, to, (r) => { const now = as(r); if (now !== r.text) { const d = dayStart(r.time, zone); days.set(d, Math.min(days.get(d) ?? Infinity, r.time)); first = Math.min(first, r.time); last = Math.max(last, r.time); } return now; }, most);
    this.#tell(c, days, first, last); return next;
  }
  #tell(c, days, from, to) {
    const at = this.h.days.stamp(); this.#told = { at, from, to }; if (!days.size) return; for (const t of days.values()) this.h.days.late(c.id, t, at);
    this.h.data.changed(c.id); this.h.tell({ at, again: [{ channel: c.name, from, to }], records: [] });
  }

  /** The next part of one that is going on. True when nothing is left. */
  work({ id }) {
    const f = this.h.one('SELECT * FROM fix WHERE id = ?', id), c = f && [...this.h.data.channels.values()].find((x) => x.id === f.channel); if (!c || f.next === null) return true;
    return this.h.ctx.storage.transactionSync(() => {
      if (f.undone !== null) return this.#back(c, f);
      const r = this.#part(c, JSON.parse(f.def), f.next); this.#write(id, this.h.one('SELECT count(*) AS n FROM was WHERE fix = ?', id).n, r.was);
      this.h.run('UPDATE fix SET n = n + ?, first = min(coalesce(first, ?), ?), last = max(coalesce(last, ?), ?), next = ? WHERE id = ?', r.n, r.first, r.first ?? f.first, r.last, r.last ?? f.last, r.next, id);
      if (r.next === null) { if (!f.n && !r.n) this.h.run('DELETE FROM fix WHERE id = ?', id); this.h.tell({ fixed: c.name }); } return r.next === null;
    });
  }

  // ---- putting back ----
  /** What it changed is as it was. When a later correction changed some of the same values, that one has to go first. */
  undo(name, id, who) {
    const c = this.h.data.channel(name), f = this.h.one('SELECT * FROM fix WHERE id = ? AND channel = ?', Number(id) || 0, c.id); if (!f || f.undone !== null) throw new Bad('no such correction', 404); this.#going(c);
    const mine = JSON.parse(f.def), later = this.h.all('SELECT id, def FROM fix WHERE channel = ? AND id > ? AND undone IS NULL AND first <= ? AND last >= ?', c.id, f.id, f.last, f.first).filter((x) => { const d = JSON.parse(x.def); return !d.field || !mine.field || d.field === mine.field; });
    if (later.length) for (const p of this.#pieces(f.id)) { const same = new Set(lines(p).map(key)); for (const x of later) for (const q of this.#pieces(x.id)) if (lines(q).some((r) => same.has(key(r)))) throw new Bad('a later correction changed the same values: put that one back first', 409); }
    return this.h.ctx.storage.transactionSync(() => {
      this.h.run('UPDATE fix SET undone = ?, undoneBy = ?, next = 0 WHERE id = ?', Date.now(), who ?? null, f.id); this.h.log(who, 'correction put back', { channel: c.name });
      const done = this.#back(c, { ...f, next: 0 }); if (!done) this.h.jobs.add('fix', { id: f.id }); return { n: f.n, ...this.#told, ...(done ? {} : { going: true }) };
    });
  }
  *#pieces(id) { for (let n = 0; ; n++) { const p = this.h.one('SELECT data FROM was WHERE fix = ? AND n = ?', id, n); if (!p) return; yield p.data; } }
  #back(c, f) {
    const { do: what, field } = JSON.parse(f.def), p = this.h.one('SELECT data FROM was WHERE fix = ? AND n = ?', f.id, f.next);
    if (p) {
      const list = lines(p.data), first = list.reduce((a, r) => Math.min(a, r.time), Infinity), last = list.reduce((a, r) => Math.max(a, r.time), -Infinity), devices = [...new Set(list.map((r) => r.device))];
      if (what === 'remove') { // one that came meanwhile with the same time stays
        const there = new Set([...this.h.data.records.all(c.id, devices, first, last + 1)].map(key)), days = new Map(), put = list.filter((r) => !there.has(key(r)));
        if (put.length) this.h.data.records.put(c.id, put); for (const r of put) { const d = dayStart(r.time, this.h.zone); days.set(d, Math.min(days.get(d) ?? Infinity, r.time)); } this.#tell(c, days, first, last);
      } else { const was = new Map(list.map((r) => [key(r), r.text])); this.#revise(c, devices, first, last + 1, (r) => { const b = was.get(key(r)); if (b === undefined) return r.text; const data = JSON.parse(r.text), old = JSON.parse(b); if (field in old) data[field] = old[field]; else delete data[field]; return JSON.stringify(data); }, Infinity); }
    }
    const more = p && this.h.one('SELECT 1 FROM was WHERE fix = ? AND n = ?', f.id, f.next + 1); this.h.run('UPDATE fix SET next = ? WHERE id = ?', more ? f.next + 1 : null, f.id); if (!more) this.h.tell({ fixed: c.name }); return !more;
  }

  // ---- for the screen ----
  /** What was put right in this channel, the newest first. */
  list(name, before = Infinity) {
    const c = this.h.data.channel(name), all = this.h.all('SELECT * FROM fix WHERE channel = ? AND id < ? ORDER BY id DESC LIMIT 51', c.id, Number.isFinite(before) ? before : Number.MAX_SAFE_INTEGER);
    return { fixes: all.slice(0, 50).map((f) => { const { of, ...def } = JSON.parse(f.def); return { id: f.id, at: f.at, who: f.who, n: f.n, ...def, ...(of ? { of: of.map((n) => ({ id: this.h.devices.id(n), name: this.h.devices.name(n) })) } : {}), ...(f.next !== null ? { going: true } : {}), ...(f.undone ? { undone: f.undone, undoneBy: f.undoneBy } : {}) }; }), more: all.length > 50 };
  }
  /** Records before this time are gone for good: so are the earlier values of them. */
  clear(channel, before) { for (const q of ['DELETE FROM was WHERE fix IN (SELECT id FROM fix WHERE channel = ? AND last < ?)', 'DELETE FROM fix WHERE channel = ? AND last < ?']) this.h.run(q, channel, before); }
}
