// Where the records are. Cloudflare counts rows, whatever their size, so many records share one: a row is one stretch of time of one
// channel, with the records of all its devices. Stretches never overlap. Inside is a line for each record, in order of time, and of
// device where the time is the same: its time, its device, its data: 1767225600000,12{"temp":21.5}. There is no line break inside
// JSON, so a line is always one record. Records of the same time are never in two rows.
// The last row also knows the time of the newest record of each device: it is written at nearly every record anyway.
// A channel has two series: its number, and the same below zero for what came with a time that was still to come (a clock that is
// wrong). Otherwise one such device would keep the last row to itself, and every other record would write two rows.
const FULL = 65_536, MOST = 131_072; // bytes. At the end a row grows to FULL, then the next begins. In the middle it may grow to MOST, then it is cut in two: the rows behind it are never touched
const SOON = 60_000, ALL = 8.64e15, LAST = Number.MAX_SAFE_INTEGER;
const bytes = (() => { const e = new TextEncoder(); return (s) => e.encode(s).length; })();
const both = (channel) => [channel, -channel], older = (a, b) => a.time - b.time || a.device - b.device;
export const PACK = 'CREATE TABLE pack (series INTEGER NOT NULL, start INTEGER NOT NULL, last INTEGER NOT NULL, newest TEXT, data TEXT NOT NULL, PRIMARY KEY (series, start))';

export class Records {
  constructor(h) { this.h = h; }
  #end(series) { return this.h.one('SELECT start, last, newest, octet_length(data) AS size FROM pack WHERE series = ? ORDER BY start DESC LIMIT 1', series); }

  // ---- keeping ----
  /** Keeps records of one channel: [{ device, time, text }]; without a time: now, or the next millisecond this device has free. Returns
   *  for each { time, again }. again: this device had one of that time; the new one is in its place. */
  put(channel, list, now = Date.now()) {
    const end = this.#end(channel), fresh = new Map(), was = new Set(), key = (time, device) => time + ',' + device, out = []; let taken, free = now;
    for (const { device, time, text } of list) {
      let t = time; if (t === undefined) { taken ??= new Set(end?.last >= now ? [...this.#span(channel, null, now)].map((r) => key(r.time, r.device)) : []); while (taken.has(key(free, device)) || fresh.has(key(free, device))) free++; t = free; }
      const k = key(t, device); out.push({ time: t, again: fresh.has(k), k }); fresh.set(k, { time: t, device, text });
    }
    const all = [...fresh.values()].sort(older), ahead = all.filter((r) => r.time > now + SOON);
    if (ahead.length < all.length) this.#put(channel, all.filter((r) => r.time <= now + SOON), end, was);
    if (ahead.length) this.#put(-channel, ahead, this.#end(-channel), was);
    return out.map(({ time, again, k }) => ({ time, again: again || was.has(k) }));
  }
  #put(series, all, end, was) {
    const known = JSON.parse(end?.newest ?? '{}'); let changed = false, told = false, i = 0;
    for (const r of all) if (!(known[r.device] >= r.time)) { known[r.device] = r.time; changed = true; }
    const newest = JSON.stringify(known);
    while (end && !told && i < all.length && all[i].time <= end.last) ({ i, told } = this.#into(series, all, i, end, was, newest));
    if (i < all.length) this.#after(series, all.slice(i), told ? this.#end(series) : end, newest);
    else if (changed && !told) this.h.run('UPDATE pack SET newest = ? WHERE series = ? AND start = ?', newest, series, end.start); // it came late, and is the newest of its device all the same
  }
  /** Behind everything there is: what nearly always happens. One row is written, however many records come together. */
  #after(series, list, end, newest) {
    const rows = end ? [{ ...end, old: true, lines: [] }] : []; let row = rows[0];
    for (const r of list) {
      const line = `${r.time},${r.device}${r.text}`, n = bytes(line) + 1;
      if (!row || (row.size + n > FULL && r.time > row.last)) rows.push(row = { start: r.time, size: 0, lines: [] });
      row.lines.push(line); row.size += n; row.last = r.time;
    }
    for (const r of rows) {
      const text = r.lines.join('\n'), knows = r === row ? newest : null;
      if (!r.old) this.h.run('INSERT INTO pack (series, start, last, newest, data) VALUES (?, ?, ?, ?, ?)', series, r.start, r.last, knows, text);
      else if (text) this.h.run('UPDATE pack SET data = data || char(10) || ?, last = ?, newest = ? WHERE series = ? AND start = ?', text, r.last, knows, series, r.start);
      else this.h.run('UPDATE pack SET newest = NULL WHERE series = ? AND start = ?', series, r.start);
    }
  }
  /** Into the middle: those from i on that belong to one row, the last that begins before them (or the first there is). Gives back
   *  where the next row's begin, and whether this was the last row. */
  #into(series, all, i, end, was, newest) {
    const what = 'SELECT start, last, octet_length(data) AS size, data FROM pack WHERE series = ?', row = this.h.one(`${what} AND start <= ? ORDER BY start DESC LIMIT 1`, series, all[i].time) ?? this.h.one(`${what} ORDER BY start LIMIT 1`, series), told = row.start === end.start;
    const next = told ? end.last + 1 : this.h.one('SELECT start FROM pack WHERE series = ? AND start > ? ORDER BY start LIMIT 1', series, row.start).start; // what is later than all goes behind, not into the middle
    const text = row.data + '\n', parts = [], start = Math.min(row.start, all[i].time); let at = 0, { size, last } = row;
    for (; i < all.length && all[i].time < next; i++) {
      const r = all[i], head = `${r.time},${r.device}`, line = `${head}${r.text}\n`, p = find(text, r.time, r.device, at); parts.push(text.slice(at, p), line); at = p; size += bytes(line); last = Math.max(last, r.time);
      if (text.startsWith(head + '{', p)) { at = text.indexOf('\n', p) + 1; size -= bytes(text.slice(p, at)); was.add(head); }
    }
    parts.push(text.slice(at)); this.#write(series, row.start, start, last, parts.join('').slice(0, -1), size, told ? newest : undefined); return { i, told };
  }
  /** A row anew. When it has grown too big: in two (or, when very much came at once, in more) of about the same size. newest: for the last row only. */
  #write(series, was, start, last, text, size, newest) {
    const change = (start, last, text, newest) => this.h.run(`UPDATE pack SET ${start === was ? '' : `start = ${Number(start)}, `}${newest === undefined ? '' : 'newest = ?, '}last = ?, data = ? WHERE series = ? AND start = ?`, ...(newest === undefined ? [] : [newest]), last, text, series, was); // where it begins is part of its key: written only when it has to be
    if (size <= MOST) return change(start, last, text, newest);
    const each = text.length / Math.round(size / FULL), pieces = []; let n = Infinity, before;
    for (const r of lines(text)) { const l = `${r.time},${r.device}${r.text}`; if (n + l.length / 2 > each && r.time !== before) { pieces.push({ start: r.time, lines: [] }); n = 0; } const p = pieces.at(-1); p.lines.push(l); p.last = before = r.time; n += l.length + 1; }
    for (const [k, p] of pieces.entries()) {
      const data = p.lines.join('\n'), knows = k === pieces.length - 1 ? newest : newest && null;
      if (!k) change(p.start, p.last, data, knows); else this.h.run('INSERT INTO pack (series, start, last, newest, data) VALUES (?, ?, ?, ?, ?)', series, p.start, p.last, knows ?? null, data);
    }
  }

  // ---- putting right ----
  /** Goes over the records of a period once more. as(r): the text a record should have; the same: nothing is done; null: it goes. Only rows in
   *  which something changed are written. most: how many rows at a time. Gives back from when on there is more, or null. */
  revise(channel, devices, from, to, as, most = 100) {
    const only = devices && new Set(devices), rows = this.#rows(channel, from, to, most), until = rows.length > most ? rows[most].start : to;
    for (const s of both(channel)) {
      const end = this.#end(s), known = JSON.parse(end?.newest ?? '{}'), gone = new Set(); if (!end) continue;
      for (const { start } of this.#rows(s, from, until)) {
        const { data } = this.h.one('SELECT data FROM pack WHERE series = ? AND start = ?', s, start), low = find(data, from), high = find(data, until), kept = []; let same = true;
        for (const r of lines(data.slice(low, high))) { const text = only && !only.has(r.device) ? r.text : as(r); if (text !== r.text) same = false; if (text !== null) kept.push(`${r.time},${r.device}${text}\n`); else if (known[r.device] === r.time) gone.add(r.device); }
        if (same) continue; const text = (data.slice(0, low) + kept.join('') + data.slice(high)).replace(/\n$/, '');
        if (text) this.#write(s, start, Number(text.slice(0, text.indexOf(','))), Number(/(?:^|\n)(-?\d+),[^\n]*$/.exec(text)[1]), text, bytes(text), start === end.start ? end.newest : undefined); else this.h.run('DELETE FROM pack WHERE series = ? AND start = ?', s, start);
      }
      for (const d of gone) { const t = this.#back(s, d, known[d] - 1, {}, Infinity).next().value?.time; if (t === undefined) delete known[d]; else known[d] = t; }
      const now = this.#end(s), text = JSON.stringify(known); if (now && now.newest !== text) this.h.run('UPDATE pack SET newest = ? WHERE series = ? AND start = ?', text, s, now.start);
    }
    return until === to ? null : until;
  }
  /** Where the rows begin that hold something of this period; one more than most. */
  #rows = (series, from, to, most = LAST) => this.h.all('SELECT start FROM pack WHERE series = ?1 AND start >= coalesce((SELECT max(start) FROM pack WHERE series = ?1 AND start <= ?2), ?2) AND start < ?3 ORDER BY start LIMIT ?4', series, from, to, Math.min(most + 1, LAST));

  // ---- reading ----
  /** The time of the newest record of each device that ever sent to this channel: { device: time }. Two rows at most. */
  newest(channel) {
    const out = {}; for (const known of this.#newest(channel)) for (const [d, t] of Object.entries(known)) if (!(out[d] >= t)) out[d] = t; return out;
  }
  #newest = (channel) => both(channel).map((s) => JSON.parse(this.h.one('SELECT newest FROM pack WHERE series = ? ORDER BY start DESC LIMIT 1', s)?.newest ?? '{}'));
  /** { time, device, text } of some devices (null: all), oldest first, from a time on up to another (that one not). after: the one that
   *  was read last. It goes on by time, not by place: what comes in between does no harm. marks: say also where a row held
   *  nothing of them ({ time, device: LAST, text: null }), so that whoever asked can stop. */
  *all(channel, devices, from, to = ALL, after = null, marks = false) {
    yield* laid(both(channel).map((s) => this.#span(s, devices && new Set(devices), after ? Math.max(from, after.time) : from, to, after, marks)), older);
  }
  *#span(series, only, from, to = ALL, after = null, marks = false) {
    for (let inside = true; ;) {
      const row = inside ? this.h.one('SELECT last, CASE WHEN last >= ?2 THEN data END AS data FROM pack WHERE series = ?1 AND start <= ?2 ORDER BY start DESC LIMIT 1', series, from) : this.h.one('SELECT last, data FROM pack WHERE series = ? AND start >= ? AND start < ? ORDER BY start LIMIT 1', series, from, to);
      if (!row?.data) { if (!inside) return; inside = false; continue; } // nothing of that time in the row before: the next one
      let found = false; inside = false;
      for (const r of lines(row.data, find(row.data, from), only)) { if (r.time >= to) return; if (after && older(r, after) <= 0) continue; found = true; yield r; }
      if (row.last >= to) return; from = row.last + 1;
      if (marks && !found) yield { time: row.last, device: LAST, text: null };
    }
  }
  /** The same of one device, newest first, from a time back. For a few only, and at once. held: one and the same object for a whole
   *  turn through the devices, which then share the rows they are in (best the one that sent last first). most: how many rows back at most. */
  *back(channel, device, until = ALL, held = {}, most = Infinity) {
    const known = (held.newest ??= this.#newest(channel));
    yield* laid(both(channel).flatMap((s, i) => (known[i][device] === undefined ? [] : [this.#back(s, device, Math.min(until, known[i][device]), held, most)])), (a, b) => b.time - a.time);
  }
  *#back(series, device, before, held, most) {
    const rows = (held.rows ??= []);
    for (let n = 0; n < most; n++) {
      let row = rows.find((r) => r.series === series && r.start <= before && before <= r.to);
      if (!row) { row = this.h.one('SELECT start, data FROM pack WHERE series = ? AND start <= ? ORDER BY start DESC LIMIT 1', series, before); if (!row) return; rows.push(Object.assign(row, { series, to: before })); if (rows.length > 10) rows.shift(); }
      const { data } = row; let end = find(data, before + 1); if (end && end < data.length) end--;
      while (end > 0) {
        const at = data.lastIndexOf('\n', end - 1) + 1, c = data.indexOf(',', at), b = data.indexOf('{', c);
        if (Number(data.slice(c + 1, b)) === device) yield { time: Number(data.slice(at, c)), device, text: data.slice(b, end) };
        end = at - 1;
      }
      before = row.start - 1;
    }
  }
  /** The time of the newest record of a device, not later than until. null: none. */
  last = (channel, device, until) => this.back(channel, device, until).next().value?.time ?? null;

  // ---- taking away ----
  /** Everything before a time, a part at a time. Returns { n: rows that changed, done }. */
  clear(channel, before) {
    let n = 0;
    for (const s of both(channel)) {
      for (;;) {
        if (n >= 1000) return { n, done: false };
        const rows = this.h.all('SELECT start, last FROM pack WHERE series = ? AND start < ? ORDER BY start LIMIT 500', s, before), old = rows.filter((r) => r.last < before); if (!rows.length) break;
        if (old.length) { this.h.run('DELETE FROM pack WHERE series = ? AND start <= ?', s, old.at(-1).start); n += old.length; }
        if (old.length < rows.length) { const { start, last } = rows.at(-1), { data } = this.h.one('SELECT data FROM pack WHERE series = ? AND start = ?', s, start), at = find(data, before), text = data.slice(at); this.#write(s, start, Number(text.slice(0, text.indexOf(','))), last, text, bytes(text)); n++; break; }
      }
      const end = this.#end(s), known = end && Object.entries(JSON.parse(end.newest)), left = known?.filter(([, t]) => t >= before); if (left?.length < known?.length) { this.h.run('UPDATE pack SET newest = ? WHERE series = ? AND start = ?', JSON.stringify(Object.fromEntries(left)), s, end.start); n++; }
    }
    return { n, done: true };
  }
}

/** Streams that are in order each, laid into one. What is in both is there once. */
function* laid(streams, order) {
  const on = streams.map((rest) => ({ rest, r: rest.next().value })).filter((x) => x.r);
  while (on.length > 1) { const o = order(on[0].r, on[1].r), x = on[o > 0 ? 1 : 0]; yield x.r; for (const y of o ? [x] : [...on]) if (!(y.r = y.rest.next().value)) on.splice(on.indexOf(y), 1); }
  if (on.length) { yield on[0].r; yield* on[0].rest; }
}
/** { time, device, text } of each line from one on. */
function* lines(text, at = 0, only = null) {
  while (at < text.length) { const c = text.indexOf(',', at), b = text.indexOf('{', c), e = text.indexOf('\n', b), end = e < 0 ? text.length : e, device = Number(text.slice(c + 1, b)); if (!only || only.has(device)) yield { time: Number(text.slice(at, c)), device, text: text.slice(b, end) }; at = end + 1; }
}
/** Where the first line begins that is not before this time and device; the end, when there is none. Halved again and again: few of them are looked at. */
function find(text, time, device = -1, low = 0) {
  for (let high = text.length; low < high;) {
    const middle = (low + high) >> 1, line = text.lastIndexOf('\n', middle - 1) + 1, c = text.indexOf(',', line), t = Number(text.slice(line, c));
    if (t > time || (t === time && Number(text.slice(c + 1, text.indexOf('{', c))) >= device)) high = line; else { const e = text.indexOf('\n', middle); low = e < 0 ? text.length : e + 1; }
  }
  return low;
}
