// Logs: one measurement, from its beginning to its end, kept as one thing with a title, a note and its data. Apart from the
// channels: the time in a log is a number that counts from its beginning, in the unit that was said at the beginning.
// The data is kept as it comes, added to the end: lines of text ("<time>,<value>,<value>\n"), or numbers as they are in
// memory (form i16 or f32: the time as an unsigned 32-bit number, then the values, all little-endian).
import { Bad } from './data.js';
import { utf8 } from './bytes.js';
const FULL = 8_000_000, ROW = 1_000_000; // of a log; of a row: adding to a row takes longer the larger it is (check 44)
const SIZE = { i16: 2, f32: 4 }, plain = (x) => x !== null && typeof x === 'object' && !Array.isArray(x), some = (v) => (v === undefined || v === null || v === '' ? null : String(v));
export const LOGS = ['CREATE TABLE logs (id INTEGER PRIMARY KEY AUTOINCREMENT, device INTEGER NOT NULL, title TEXT, note TEXT, unit TEXT NOT NULL, fields TEXT NOT NULL, form TEXT NOT NULL, line INTEGER NOT NULL, started INTEGER NOT NULL, ended INTEGER)',
  'CREATE TABLE logdata (log INTEGER NOT NULL, n INTEGER NOT NULL, before INTEGER NOT NULL, at INTEGER NOT NULL, piece INTEGER, upto REAL, data BLOB NOT NULL, PRIMARY KEY (log, n)) WITHOUT ROWID'];

export class Logs {
  constructor(h) { this.h = h; }
  #get(id) { const m = /^l(\d+)$/.exec(id ?? ''); return (m && this.h.one('SELECT * FROM logs WHERE id = ?', Number(m[1]))) || (() => { throw new Bad('no such log', 404); })(); }
  #end = (n) => this.h.one('SELECT n, before, at, piece, upto, octet_length(data) AS size FROM logdata WHERE log = ? ORDER BY n DESC LIMIT 1', n);
  /** A log on a line is being written as long as that line is open. Over HTTP there is no line: whatever comes is added until its end is said, and it counts as being written for a minute after the last piece. */
  #going = (l, last) => l.ended === null && (l.line ? this.h.ctx.getWebSockets(`d${l.device}`).some((w) => w.readyState === WebSocket.READY_STATE_OPEN && w.deserializeAttachment()?.logs?.includes(l.id)) : Date.now() - last < 60_000);
  #shown(l, e = this.#end(l.id)) {
    return { id: `l${l.id}`, device: this.h.devices.id(l.device), name: this.h.devices.name(l.device), title: l.title, note: l.note, unit: l.unit, fields: JSON.parse(l.fields), form: l.form, started: l.started, last: e?.at ?? l.started, going: this.#going(l, e?.at ?? l.started), over: l.ended !== null, bytes: e ? e.before + e.size : 0, upto: e?.upto ?? null };
  }
  list = () => this.h.all('SELECT * FROM logs ORDER BY id DESC').map((l) => this.#shown(l));
  get = (id) => this.#shown(this.#get(id));

  /** Begins one. line: it belongs to a line, and ends with it. */
  begin(device, x, line = false) {
    if (!plain(x)) throw new Bad('not an object');
    const fields = (Array.isArray(x.fields) ? x.fields : []).map((f) => (typeof f === 'string' ? { name: f } : f)), form = x.form ?? 'text';
    if (!fields.length || fields.some((f) => !plain(f) || !some(f.name) || (f.scale !== undefined && !Number.isFinite(f.scale)))) throw new Bad('fields: a list of names, like ["ax", "ay"]');
    if (form !== 'text' && !SIZE[form]) throw new Bad('form: text, i16 or f32');
    const l = this.h.one('INSERT INTO logs (device, title, note, unit, fields, form, line, started) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING *', device, some(x.title), some(x.note), some(x.unit) ?? 'ms', JSON.stringify(fields.map(({ name, unit, scale }) => ({ name: String(name), ...(some(unit) ? { unit: String(unit) } : {}), ...(scale !== undefined ? { scale } : {}) }))), form, line ? 1 : 0, Date.now());
    this.h.tell({ log: `l${l.id}` });
    return l.id;
  }
  /** What a device says to one of its logs: { data, title, note, end }. piece: the number of this piece, so that one that is sent twice is kept once. */
  said(device, id, x, { piece = null, line = null } = {}) {
    const l = this.#get(id); if (l.device !== device) throw new Bad('no such log', 404);
    if (!plain(x)) throw new Bad('not an object');
    const over = l.ended !== null || (l.line ? !line?.includes(l.id) : false); let e = this.#end(l.id);
    if (x.data !== undefined && !(piece !== null && e?.piece >= piece)) { if (over) throw new Bad('this log has ended', 409); e = this.#add(l, e, x.data, piece); }
    if (x.title !== undefined || x.note !== undefined) this.change(id, x);
    if (x.end && l.ended === null) this.end(l.id);
    this.h.tell({ log: id, now: this.#shown(this.#get(id), e) }); // who looks at it fetches only what is new
    return { log: id, bytes: e ? e.before + e.size : 0 };
  }
  #add(l, e, data, piece) {
    const bytes = typeof data === 'string' ? utf8(data.endsWith('\n') || !data ? data : data + '\n') : new Uint8Array(data), wide = JSON.parse(l.fields).length; let upto;
    if (!bytes.length) return e;
    if (l.form === 'text') {
      const lines = (typeof data === 'string' ? data : new TextDecoder().decode(bytes)).split('\n'); if (lines.at(-1) === '') lines.pop();
      for (const s of lines) { const v = s.split(','); if (v.length !== wide + 1 || v[0].trim() === '' || v.some((y) => !Number.isFinite(Number(y)))) throw new Bad(`a line is the time and ${wide} value${wide > 1 ? 's' : ''}: ${s.slice(0, 80)}`); }
      upto = Number(lines.at(-1).split(',')[0]);
    } else {
      const row = 4 + SIZE[l.form] * wide; if (typeof data === 'string' || bytes.length % row) throw new Bad(`a row is ${row} bytes`);
      upto = new DataView(bytes.buffer, bytes.byteOffset).getUint32(bytes.length - row, true);
    }
    const had = e ? e.before + e.size : 0, now = Date.now();
    if (had + bytes.length > FULL) { this.end(l.id); throw new Bad('the log is full', 413); }
    if (e && e.size + bytes.length <= ROW) { this.h.run('UPDATE logdata SET data = CAST(data || ? AS BLOB), at = ?, piece = ?, upto = ? WHERE log = ? AND n = ?', bytes, now, piece, upto, l.id, e.n); return { ...e, size: e.size + bytes.length }; }
    let last; for (let i = 0; i < bytes.length; i += ROW) { const part = bytes.slice(i, i + ROW); last = { n: (last ?? e ?? { n: -1 }).n + 1, before: had + i, size: part.length }; this.h.run('INSERT INTO logdata (log, n, before, at, piece, upto, data) VALUES (?, ?, ?, ?, ?, ?, ?)', l.id, last.n, last.before, now, piece, upto, part); }
    return last;
  }
  end(n) { if (this.h.one('UPDATE logs SET ended = ? WHERE id = ? AND ended IS NULL RETURNING id', Date.now(), n)) this.h.tell({ log: `l${n}`, now: this.get(`l${n}`) }); }
  change(id, x) { const l = this.#get(id); this.h.run('UPDATE logs SET title = ?, note = ? WHERE id = ?', x.title === undefined ? l.title : some(x.title), x.note === undefined ? l.note : some(x.note), l.id); }
  remove(id) { const l = this.#get(id); this.h.run('DELETE FROM logdata WHERE log = ?', l.id); this.h.run('DELETE FROM logs WHERE id = ?', l.id); }
  /** The data as it was kept, from that byte on. */
  data(id, from = 0) {
    const l = this.#get(id), h = this.h, e = this.#end(l.id); let n = h.one('SELECT max(n) AS n FROM logdata WHERE log = ? AND before <= ?', l.id, from)?.n ?? 0; const to = e ? e.before + e.size : 0; let at = from;
    const body = new ReadableStream({ pull(c) { const p = at < to && h.one('SELECT before, data FROM logdata WHERE log = ? AND n = ?', l.id, n++); if (!p) return c.close(); const b = new Uint8Array(p.data, Math.max(0, at - p.before), undefined); const all = b.subarray(0, to - at); at += all.length; if (all.length) c.enqueue(all); } });
    return new Response(body, { headers: { 'Content-Type': 'application/octet-stream' } });
  }
}
