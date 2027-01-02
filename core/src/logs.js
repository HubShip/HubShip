// Logs: one measurement, from its beginning to its end, kept as one thing with a title, a note and its data. What kind of
// measurement it is, its category says: a word that is there as soon as something is sent to it. Apart from the channels: each row of a log begins with its index, a number that says where on the graph it is (the time since the beginning, an angle, or just 0, 1, 2 …), in the unit that was said at the beginning, if it has one.
// The data is kept as it comes, in the order in which it came: lines of text ("<index>,<value>,<value>\n"), or numbers as they are in
// memory (form i16 or f32: the index as an unsigned 32-bit number, then the values, all little-endian).
import { Bad } from './data.js';
import { utf8 } from './bytes.js';
import { fits } from './rules.js';
import { columns } from './screen/trace.js';
import { csvLine } from './sheet.js';
import { show } from './time.js';
const ROW = 1_000_000; // bytes of a row: adding to one takes longer the larger it is (check 44). A log is as many rows as it needs
const SIZE = { i16: 2, f32: 4 }, plain = (x) => x !== null && typeof x === 'object' && !Array.isArray(x), some = (v) => (v === undefined || v === null || v === '' ? null : String(v));
export const LOGS = ['CREATE TABLE logs (id INTEGER PRIMARY KEY AUTOINCREMENT, category TEXT NOT NULL, device INTEGER NOT NULL, title TEXT, result TEXT, note TEXT, unit TEXT, fields TEXT NOT NULL, form TEXT NOT NULL, line INTEGER NOT NULL, started INTEGER NOT NULL, ended INTEGER, told TEXT)', 'CREATE INDEX logs_category ON logs (category, id)',
  'CREATE TABLE logdata (log INTEGER NOT NULL, n INTEGER NOT NULL, before INTEGER NOT NULL, at INTEGER NOT NULL, piece INTEGER, total INTEGER NOT NULL, upto REAL, data BLOB NOT NULL, PRIMARY KEY (log, n)) WITHOUT ROWID'];

/** The lines of a text, a part at a time: a large piece is not in memory twice as a list of texts. */
function* lines(bytes) { const d = new TextDecoder(); for (let i = 0, to; i < bytes.length; i = to) { to = i + 262_144 >= bytes.length ? bytes.length : bytes.lastIndexOf(10, i + 262_144) + 1; if (to <= i) to = bytes.indexOf(10, i) + 1; const l = d.decode(bytes.subarray(i, to)).split('\n'); l.pop(); yield* l; } }

export class Logs {
  constructor(h) { this.h = h; }
  #get(id) { const m = /^l(\d+)$/.exec(id ?? ''); return (m && this.h.one('SELECT * FROM logs WHERE id = ?', Number(m[1]))) || (() => { throw new Bad('no such log', 404); })(); }
  #end = (n) => this.h.one('SELECT n, before, at, piece, total, upto, octet_length(data) AS size FROM logdata WHERE log = ? ORDER BY n DESC LIMIT 1', n);
  /** A log on a line is being written as long as that line is open. Over HTTP there is no line: whatever comes is added until its end is said, and it counts as being written for a minute after the last piece. */
  #going = (l, last) => l.ended === null && (l.line ? this.h.ctx.getWebSockets(`d${l.device}`).some((w) => w.readyState === WebSocket.READY_STATE_OPEN && w.deserializeAttachment()?.logs?.includes(l.id)) : Date.now() - last < 60_000);
  #shown(l, e = this.#end(l.id)) {
    return { id: `l${l.id}`, category: l.category, device: this.h.devices.id(l.device), name: this.h.devices.name(l.device), title: l.title, result: l.result, note: l.note, unit: l.unit, fields: JSON.parse(l.fields), form: l.form, started: l.started, last: e?.at ?? l.started, going: this.#going(l, e?.at ?? l.started), over: l.ended !== null, bytes: e ? e.before + e.size : 0, rows: e?.total ?? 0, upto: e?.upto ?? null };
  }
  categories = () => this.h.all('SELECT category AS name, count(*) AS logs, max(id) AS newest FROM logs GROUP BY category ORDER BY category').map(({ newest, ...c }) => ({ ...c, last: this.#get(`l${newest}`).started }));
  list = (category) => this.h.all('SELECT * FROM logs WHERE category = ? ORDER BY id DESC', category).map((l) => this.#shown(l));
  get = (id) => this.#shown(this.#get(id));
  /** For the Automations: the row of a log, with how far it got and when something came last. null when it was deleted. */
  now(n) { const l = this.h.one('SELECT * FROM logs WHERE id = ?', n), e = l && this.#end(n); return l ? { ...l, rows: e?.total ?? 0, upto: e?.upto ?? null, at: e?.at ?? l.started } : null; }
  newest = (category) => this.h.one(`SELECT max(id) AS id FROM logs${category ? ' WHERE category = ?' : ''}`, ...(category ? [category] : []))?.id;
  told(n, automation) { this.h.run("UPDATE logs SET told = coalesce(told || ',', '') || ? WHERE id = ?", String(automation), n); }

  /** Begins one. line: it belongs to a line, and ends with it. */
  begin(device, category, x, line = false) {
    if (!plain(x)) throw new Bad('not an object');
    if (typeof category !== 'string' || !category.trim() || category.length > 200 || /[\u0000-\u001f/]/.test(category)) throw new Bad('category: what kind of measurement this is, like "roast"');
    const fields = (Array.isArray(x.fields) ? x.fields : []).map((f) => (typeof f === 'string' ? { name: f } : f)), form = x.form ?? 'text';
    if (!fields.length || fields.some((f) => !plain(f) || !some(f.name) || (f.scale !== undefined && !Number.isFinite(f.scale)))) throw new Bad('fields: a list of names, like ["ax", "ay"]');
    if (form !== 'text' && !SIZE[form]) throw new Bad('form: text, i16 or f32');
    const l = this.h.one('INSERT INTO logs (category, device, title, result, note, unit, fields, form, line, started) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *', category, device, some(x.title), some(x.result), some(x.note), some(x.unit), JSON.stringify(fields.map(({ name, unit, scale }) => ({ name: String(name), ...(some(unit) ? { unit: String(unit) } : {}), ...(scale !== undefined ? { scale } : {}) }))), form, line ? 1 : 0, Date.now());
    this.h.tell({ log: `l${l.id}`, category });
    return l.id;
  }
  /** What a device says to one of its logs: { data, title, result, note, end }. piece: the number of this piece, so that one that is sent twice is kept once. category: the one that the URL names. */
  said(device, id, x, { piece = null, line = null, category } = {}) {
    const l = this.#get(id); if (l.device !== device || (category !== undefined && l.category !== category)) throw new Bad('no such log', 404);
    if (!plain(x)) throw new Bad('not an object');
    const over = l.ended !== null || (l.line ? !line?.includes(l.id) : false); let e = this.#end(l.id);
    if (x.data !== undefined && !(piece !== null && e?.piece >= piece)) { if (over) throw new Bad('this log has ended', 409); e = this.#add(l, e, x.data, piece); }
    this.change(id, x);
    if (l.ended === null) { if (x.end) this.end(l.id); else this.h.automations.logging(l); }
    this.h.tell({ log: id, category: l.category, now: this.#shown(this.#get(id), e) }); // who looks at it fetches only what is new
    return { log: id, bytes: e ? e.before + e.size : 0 };
  }
  #add(l, e, data, piece) {
    let bytes = typeof data === 'string' && l.form === 'text' ? utf8(data) : new Uint8Array(data), upto, total = e?.total ?? 0; const wide = JSON.parse(l.fields).length;
    if (!bytes.length && typeof data !== 'string') return e; if (!data) return e;
    if (l.form === 'text') {
      if (bytes.at(-1) !== 10) { const whole = new Uint8Array(bytes.length + 1); whole.set(bytes); whole[bytes.length] = 10; bytes = whole; }
      for (const s of lines(bytes)) { const v = s.split(','); if (v.length !== wide + 1 || v[0].trim() === '' || v.some((y) => !Number.isFinite(Number(y)))) throw new Bad(`a line is the index (a number) and ${wide} value${wide > 1 ? 's' : ''}: ${s.slice(0, 80)}`); upto = Number(v[0]); total++; }
    } else {
      const row = 4 + SIZE[l.form] * wide; if (typeof data === 'string' || bytes.length % row) throw new Bad(`a row is ${row} bytes`);
      upto = new DataView(bytes.buffer, bytes.byteOffset).getUint32(bytes.length - row, true); total += bytes.length / row;
    }
    const had = e ? e.before + e.size : 0, now = Date.now();
    if (e && e.size + bytes.length <= ROW) { this.h.run('UPDATE logdata SET data = CAST(data || ? AS BLOB), at = ?, piece = ?, total = ?, upto = ? WHERE log = ? AND n = ?', bytes, now, piece, total, upto, l.id, e.n); return { ...e, at: now, piece, total, upto, size: e.size + bytes.length }; }
    let last; for (let i = 0; i < bytes.length; i += ROW) { const part = bytes.slice(i, i + ROW); last = { n: (last ?? e ?? { n: -1 }).n + 1, before: had + i, at: now, piece, total, upto, size: part.length }; this.h.run('INSERT INTO logdata (log, n, before, at, piece, total, upto, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', l.id, last.n, last.before, now, piece, total, upto, part); }
    return last;
  }
  /** how: 'ended' (the device said so) or 'cut' (its line). */
  end(n, how = 'ended') { const l = this.h.one('UPDATE logs SET ended = ? WHERE id = ? AND ended IS NULL RETURNING category', Date.now(), n); if (!l) return; this.h.tell({ log: `l${n}`, category: l.category, now: this.get(`l${n}`) }); this.h.automations.logged(this.now(n), how); }
  /** Its title, its result and its note: what is given takes the place of what was there. */
  change(id, x) { const l = this.#get(id), now = ['title', 'result', 'note'].map((k) => (x[k] === undefined ? l[k] : some(x[k]))); if (now[0] !== l.title || now[1] !== l.result || now[2] !== l.note) this.h.run('UPDATE logs SET title = ?, result = ?, note = ? WHERE id = ?', ...now, l.id); }
  write(id, x) { this.change(id, x); const now = this.get(id); this.h.tell({ log: id, category: now.category, now }); } // by a person
  remove(id) { const l = this.#get(id); this.h.run('DELETE FROM logdata WHERE log = ?', l.id); this.h.run('DELETE FROM logs WHERE id = ?', l.id); this.h.tell({ log: id, category: l.category }); }

  // ---- for programs and an AI: they only look ----
  #facts = (l) => ({ id: l.id, category: l.category, title: l.title, result: l.result, note: l.note, device: l.device, name: l.name, unit: l.unit, fields: l.fields.map(({ name, unit }) => ({ name, ...(unit ? { unit } : {}) })), started: show(l.started, this.h.zone), last: show(l.last, this.h.zone), ended: l.over, rows: l.rows, lastIndex: l.upto, bytes: l.bytes });
  known = () => this.categories().map((c) => ({ ...c, last: show(c.last, this.h.zone) }));
  one(category, id) { const l = this.get(id); if (l.category !== category) throw new Bad('no such log', 404); return this.#facts(l); }
  /** Those of a category, the newest first, 100 at a time. from, to: when they began. where: title, result, note, name, rows, lastIndex. */
  found(category, { from, to, devices, where, before }) {
    const logs = []; for (let id = before ?? Number.MAX_SAFE_INTEGER; ;) {
      const some = this.h.all('SELECT * FROM logs WHERE category = ? AND id < ? ORDER BY id DESC LIMIT 100', category, id);
      for (const l of some) { id = l.id; if (l.started < from || l.started >= to || (devices && !devices.includes(l.device))) continue; const x = this.#facts(this.#shown(l)); if (where.every((w) => fits(x[w.field] ?? '', w)) && logs.push(x) === 100) return { logs, before: id }; }
      if (some.length < 100) return { logs, before: null };
    }
  }
  *#kept(n) { for (let i = 0, p; (p = this.h.one('SELECT data FROM logdata WHERE log = ? AND n = ?', n, i)); i++) yield new Uint8Array(p.data); }
  /** Its data as columns of numbers, a part at a time. */
  *#parts(id) { const l = this.#get(id), c = columns({ ...l, fields: JSON.parse(l.fields) }); for (const b of this.#kept(l.id)) { c.n = 0; yield c.take(b); } }
  /** All of it as a CSV, in the order in which it came. Lines of text are one already. */
  *#lines(id) { const { unit, form, fields } = this.get(id); yield utf8(csvLine([unit ? `index (${unit})` : 'index', ...fields.map((f) => f.name + (f.unit ? ` (${f.unit})` : ''))])); if (form === 'text' && fields.every((f) => f.scale === undefined)) yield* this.#kept(this.#get(id).id); else for (const c of this.#parts(id)) yield utf8(c.csv()); }
  csv(category, id) { this.one(category, id); const l = this.#lines(id); return new Response(new ReadableStream({ pull(c) { const { done, value } = l.next(); if (done) c.close(); else if (value.length) c.enqueue(value); } }), { headers: { 'Content-Type': 'text/csv; charset=utf-8' } }); }
  /** What lies between two indexes, from the smallest to the largest. Not more rows than "points": as they are. More: as many steps, each with the lowest, the highest and the average of its values. */
  part(category, id, { from = -Infinity, to = Infinity, points = 100, names }) {
    const l = this.one(category, id), which = (names ?? l.fields.map((f) => f.name)).map((name) => { const i = l.fields.findIndex((f) => f.name === name); if (i < 0) throw new Bad(`${name}: this log has no such field`); return i; }), short = (v) => (Number.isFinite(v) ? Number(v.toPrecision(7)) : null);
    const sums = () => which.map(() => ({ n: 0, sum: 0, min: Infinity, max: -Infinity })), add = (s, y, i) => { for (let k = 0; k < which.length; k++) { const v = y[which[k]][i]; if (v !== v) continue; const o = s[k]; o.n++; o.sum += v; if (v < o.min) o.min = v; if (v > o.max) o.max = v; } }, told = (o) => [short(o.min), short(o.max), o.n ? short(o.sum / o.n) : null];
    const each = (f) => { for (const { n, x, y } of this.#parts(id)) for (let i = 0; i < n; i++) if (x[i] >= from && x[i] <= to) f(x[i], y, i); };
    const all = sums(); let count = 0, low = Infinity, high = -Infinity, rows = []; each((x, y, i) => { count++; if (x < low) low = x; if (x > high) high = x; add(all, y, i); if (count <= points) rows.push([x, ...which.map((k) => short(y[k][i]))]); });
    const say = (x) => Number(x.toPrecision(15)), out = { id, unit: l.unit, from: count ? low : null, to: count ? high : null, count, fields: which.map((k, i) => { const [min, max, avg] = told(all[i]); return { ...l.fields[k], min, max, avg }; }) }, fields = which.map((k) => l.fields[k].name);
    if (count <= points) return { ...out, step: null, columns: ['index', ...fields], rows: rows.sort((a, b) => a[0] - b[0]) };
    const step = (high - low) / points || 1, steps = new Array(points); each((x, y, i) => { const k = Math.min(points - 1, Math.floor((x - low) / step)); add(steps[k] ??= sums(), y, i); });
    return { ...out, step: say(step), columns: ['index', ...fields.flatMap((f) => [`${f}.min`, `${f}.max`, `${f}.avg`])], rows: [...steps.entries()].filter(([, s]) => s).map(([k, s]) => [say(low + k * step), ...s.flatMap(told)]) };
  }
  /** The data as it was kept, from that byte on (and up to that one). */
  data(id, from = 0, until = Infinity) {
    const l = this.#get(id), h = this.h, e = this.#end(l.id); let n = h.one('SELECT n FROM logdata WHERE log = ? AND before <= ? ORDER BY n DESC LIMIT 1', l.id, from)?.n ?? 0; const to = Math.min(until, e ? e.before + e.size : 0); let at = from;
    const body = new ReadableStream({ pull(c) { const p = at < to && h.one('SELECT before, data FROM logdata WHERE log = ? AND n = ?', l.id, n++); if (!p) return c.close(); const b = new Uint8Array(p.data, Math.max(0, at - p.before), undefined); const all = b.subarray(0, to - at); at += all.length; if (all.length) c.enqueue(all); } });
    return new Response(body, { headers: { 'Content-Type': 'application/octet-stream' } });
  }
}
