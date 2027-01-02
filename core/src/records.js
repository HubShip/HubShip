// Where the records are. Cloudflare counts rows, whatever their size, so many records share one: a row is one channel, one
// device, one stretch of time. Stretches never overlap. Inside is a line for each record, oldest first: its time, then its
// data: 1767225600000{"temp":21.5}. There is no line break inside JSON, so a line is always one record.
const FULL = 65_536, MOST = 131_072; // bytes. At the end a row grows to FULL, then the next begins. In the middle it may grow to MOST, then it is cut in two: the rows behind it are never touched
const TAIL = 4000, HELD = 16_000_000; // letters: the end of a row, where the newest are; and what may be in memory while many devices are laid into each other
const AT = 'channel = ? AND device = ?', ALL = 8.64e15;
const bytes = (() => { const e = new TextEncoder(); return (s) => e.encode(s).length; })();
const own = (s) => (' ' + s).slice(1); // a part of a long text keeps all of it in memory; this does not

export class Records {
  constructor(h) { this.h = h; }

  // ---- keeping ----
  /** Keeps records of one device in one channel: [{ time, text }]; without a time: now, or the next free millisecond. Returns for
   *  each { time, again }. again: there was one of that time; the new one is in its place. */
  put(channel, device, list, now = Date.now()) {
    const END = `SELECT start, last, octet_length(data) AS size FROM pack WHERE ${AT} ORDER BY start DESC LIMIT 1`, end = this.h.one(END, channel, device), fresh = new Map(), out = []; let taken, free = now;
    for (const { time, text } of list) {
      let t = time; if (t === undefined) { taken ??= new Set(end?.last >= now ? [...this.span(channel, device, now)].map((r) => r[0]) : []); while (taken.has(free) || fresh.has(free)) free++; t = free; }
      out.push({ time: t, again: fresh.has(t) }); fresh.set(t, text);
    }
    const all = [...fresh].sort((a, b) => a[0] - b[0]), was = new Set();
    let i = 0; while (end && i < all.length && all[i][0] <= end.last) i = this.#into(channel, device, all, i, end, was);
    if (i < all.length) this.#after(channel, device, i ? this.h.one(END, channel, device) : end, all.slice(i));
    for (const o of out) o.again ||= was.has(o.time);
    return out;
  }
  /** Behind everything there is: what nearly always happens. One row is written, however many records come together. */
  #after(channel, device, end, list) {
    let lines = [], size = end?.size ?? 0, old = end, first = null;
    const write = (last) => { if (!lines.length) return; const text = lines.join('\n'); if (old) this.h.run(`UPDATE pack SET data = data || char(10) || ?, last = ? WHERE ${AT} AND start = ?`, text, last, channel, device, old.start); else this.h.run('INSERT INTO pack (channel, device, start, last, data) VALUES (?, ?, ?, ?, ?)', channel, device, first, last, text); lines = []; };
    let last; for (const [time, text] of list) {
      const line = time + text, n = bytes(line) + 1;
      if (size && size + n > FULL) { write(last); old = null; size = 0; }
      if (!size) first = time; lines.push(line); size += n; last = time;
    }
    write(last);
  }
  /** Into the middle: those from i on that belong to one row, the last that begins before them (or the first there is). Returns where the next row's begin. */
  #into(channel, device, all, i, end, was) {
    const t = all[i][0], what = 'SELECT start, last, octet_length(data) AS size, data FROM pack', row = this.h.one(`${what} WHERE ${AT} AND start <= ? ORDER BY start DESC LIMIT 1`, channel, device, t) ?? this.h.one(`${what} WHERE ${AT} ORDER BY start LIMIT 1`, channel, device);
    const next = row.start === end.start ? end.last + 1 : this.h.one(`SELECT start FROM pack WHERE ${AT} AND start > ? ORDER BY start LIMIT 1`, channel, device, row.start).start; // what is later than all goes behind, not into the middle
    const text = row.data + '\n', parts = []; let at = 0, { size, last } = row, j = i;
    for (; j < all.length && all[j][0] < next; j++) {
      const [time, data] = all[j], line = `${time}${data}\n`, p = find(text, time, at); parts.push(text.slice(at, p), line); at = p; size += bytes(line); last = Math.max(last, time);
      if (text.startsWith(`${time}{`, p)) { at = text.indexOf('\n', p) + 1; size -= bytes(text.slice(p, at)); was.add(time); }
    }
    parts.push(text.slice(at)); this.#write(channel, device, row.start, Math.min(row.start, t), last, parts.join('').slice(0, -1), size); return j;
  }
  /** A row anew. When it has grown too big: in two (or, when very much came at once, in more) of about the same size. */
  #write(channel, device, was, start, last, text, size) {
    const change = (start, last, text) => this.h.run(`UPDATE pack SET ${start === was ? '' : `start = ${Number(start)}, `}last = ?, data = ? WHERE ${AT} AND start = ?`, last, text, channel, device, was); // where it begins is part of its key: written only when it is another
    if (size <= MOST) return change(start, last, text);
    const each = text.length / Math.round(size / FULL), pieces = [[]]; let n = 0;
    for (const r of records(text)) { const l = String(r[0]).length + r[1].length + 1; if (n && n + l / 2 > each) { pieces.push([]); n = 0; } pieces.at(-1).push(r); n += l; }
    for (const [k, l] of pieces.entries()) { const data = l.map(([a, b]) => a + b).join('\n'); if (!k) change(l[0][0], l.at(-1)[0], data); else this.h.run('INSERT INTO pack (channel, device, start, last, data) VALUES (?, ?, ?, ?, ?)', channel, device, l[0][0], l.at(-1)[0], data); }
  }

  // ---- reading ----
  /** The devices that ever sent to this channel, found by stepping from one to the next. */
  devices(channel) {
    const out = []; let at = -1;
    for (;;) { const r = this.h.one('SELECT device FROM pack WHERE channel = ? AND device > ? ORDER BY device LIMIT 1', channel, at); if (!r) return out; out.push(at = r.device); }
  }
  /** [time, text] of one device, oldest first, from a time on up to another (that one not). It goes on by time, not by place: what comes in
   *  between does no harm. most: how many letters of a row are kept while whoever reads is at another device. */
  *span(channel, device, from, to = ALL, most = Infinity) {
    for (let inside = true; ;) {
      const row = inside ? this.h.one(`SELECT CASE WHEN last >= ?3 THEN data END AS data FROM pack WHERE channel = ?1 AND device = ?2 AND start <= ?3 ORDER BY start DESC LIMIT 1`, channel, device, from) : this.h.one(`SELECT data FROM pack WHERE ${AT} AND start >= ? AND start < ? ORDER BY start LIMIT 1`, channel, device, from, to);
      if (!row?.data) { if (!inside) return; inside = false; continue; } // nothing of that time in the row before: the next one
      let text = row.data, at = find(text, from); row.data = null; inside = false;
      if (text.length - at > most) { const cut = text.indexOf('\n', at + most); inside = cut > 0; text = own(text.slice(at, inside ? cut : undefined)); at = 0; }
      for (const r of records(text, at)) { if (r[0] >= to) return; yield r; from = r[0] + 1; }
    }
  }
  /** [time, text] of one device, newest first, from a time back. For a few only, and at once. */
  *back(channel, device, until = ALL) {
    for (let before = until; ;) {
      const row = this.h.one(`SELECT start, substr(data, ${-TAIL}) AS data, length(data) > ${TAIL} AS more FROM pack WHERE ${AT} AND start <= ? ORDER BY start DESC LIMIT 1`, channel, device, before); if (!row) return;
      let text = row.data, end = text.length;
      for (;;) {
        let at = end && text.lastIndexOf('\n', end - 1) + 1; // end 0: the part taken began with a line break
        if (!at && row.more) { row.more = 0; text = this.h.one(`SELECT data FROM pack WHERE ${AT} AND start = ?`, channel, device, row.start).data; end += text.length - row.data.length; at = text.lastIndexOf('\n', end - 1) + 1; }
        const b = text.indexOf('{', at), time = Number(text.slice(at, b)); if (time <= until) yield [time, text.slice(b, end)];
        if (!at) break; end = at - 1;
      }
      before = row.start - 1;
    }
  }
  /** The time of the newest record, not later than until. null: none. */
  last(channel, device, until = ALL) {
    const r = this.h.one(`SELECT last FROM pack WHERE ${AT} AND start <= ? ORDER BY start DESC LIMIT 1`, channel, device, until); if (!r) return null;
    return r.last <= until ? r.last : this.back(channel, device, until).next().value[0];
  }
  /** { time, device, text } of many devices in order of time. Each is a stream of its own, already in order; they are laid into each other. after: the one that was read last. */
  *all(channel, devices, from, to, after = null) {
    const most = Math.max(TAIL, Math.floor(HELD / (devices.length || 1))), streams = devices.map((device) => ({ device, rest: this.span(channel, device, after ? Math.max(from, after.time + (device <= after.device ? 1 : 0)) : from, to, most) }));
    const step = (s) => { const { value } = s.rest.next(); s.time = value ? value[0] : Infinity; s.text = value?.[1]; };
    for (const s of streams) step(s);
    for (;;) {
      let best = null; for (const s of streams) if (s.time < (best?.time ?? Infinity)) best = s; // of the same time: the device that comes first
      if (!best) return;
      const r = { time: best.time, device: best.device, text: best.text }; step(best); yield r;
    }
  }

  // ---- taking away ----
  /** Everything before a time, a part at a time. Returns { n: rows that changed, done }. */
  clear(channel, before) {
    let n = 0;
    for (const d of this.devices(channel)) for (;;) {
      if (n >= 1000) return { n, done: false };
      const rows = this.h.all(`SELECT start, last FROM pack WHERE ${AT} AND start < ? ORDER BY start LIMIT 500`, channel, d, before), old = rows.filter((r) => r.last < before); if (!rows.length) break;
      if (old.length) { this.h.run(`DELETE FROM pack WHERE ${AT} AND start <= ?`, channel, d, old.at(-1).start); n += old.length; }
      if (old.length < rows.length) { const { start, last } = rows.at(-1), { data } = this.h.one(`SELECT data FROM pack WHERE ${AT} AND start = ?`, channel, d, start), at = find(data, before); this.#write(channel, d, start, Number(data.slice(at, data.indexOf('{', at))), last, data.slice(at), 0); n++; break; } // the one in which that time lies
    }
    return { n, done: true };
  }

  // ---- from before ----
  /** Until schema 6 a record was a row of its own, in "record". Whatever is there (this also runs after an older version was in use again) moves here, so many at a time. Returns true when nothing is left. */
  gather(most) {
    const at = this.h.setting('gather') ?? [-1, -1, 0]; let n = 0, now = null, list = [];
    const put = () => { if (list.length) this.put(...now, list); list = []; };
    for (const r of this.h.sql.exec('SELECT channel, device, time, data FROM record WHERE (channel, device, time) > (?, ?, ?) ORDER BY channel, device, time LIMIT ?', ...at, most)) {
      if (!now || now[0] !== r.channel || now[1] !== r.device || list.length >= 2000) { put(); now = [r.channel, r.device]; }
      list.push({ time: r.time, text: r.data }); n++; at.splice(0, 3, r.channel, r.device, r.time);
    }
    put(); if (!n && !this.h.setting('gather')) return true;
    if (n === most) { this.h.set('gather', at); return false; }
    this.h.sql.exec('DROP TABLE record'); this.h.sql.exec(RECORD); this.h.run("DELETE FROM setting WHERE key = 'gather'"); this.h.forget(); // the table stays, empty: a version before looks for it. Taken away whole, it is not counted
    this.h.days.renew(); return true;
  }
}
export const RECORD = 'CREATE TABLE record (channel INTEGER NOT NULL, device INTEGER NOT NULL, time INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (channel, device, time)) WITHOUT ROWID';

/** [time, text] of each line. */
function* records(text, at = 0) {
  while (at < text.length) { const b = text.indexOf('{', at), e = text.indexOf('\n', b), end = e < 0 ? text.length : e; yield [Number(text.slice(at, b)), text.slice(b, end)]; at = end + 1; }
}
/** Where the first line begins that is not before a time; the end, when there is none. Halved again and again: few of them are looked at. */
function find(text, time, low = 0) {
  for (let high = text.length; low < high;) {
    const middle = (low + high) >> 1, line = text.lastIndexOf('\n', middle - 1) + 1;
    if (Number(text.slice(line, text.indexOf('{', line))) >= time) high = line; else { const e = text.indexOf('\n', middle); low = e < 0 ? text.length : e + 1; }
  }
  return low;
}
