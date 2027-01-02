// What this browser keeps of what was collected: day by day, also when the page is closed. It asks the server only for what
// it has not got, and adds what arrives on the line. A day that can still grow is held as its records; one that is over, for a
// long period, in steps (of 15 or 60 minutes, or the whole day) with their average, lowest and highest. It runs in the browser.
export function store(fits, read) { // read(body): asks the server, and gives back its answer
  const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, FINER = { raw: ['raw'], 15: [15, 'raw'], 60: [60, 15, 'raw'], 1440: [1440, 60, 15, 'raw'] }, ROOM = 300_000;
  let zone = 'UTC', clock = null, ends = new Map(), skew = 0, good = null, from = Infinity, disk = null, today = [0, 0]; // from: since this stamp the line has told everything
  const held = new Map(), flying = new Set(), names = {}, others = typeof BroadcastChannel === 'function' ? new BroadcastChannel('hubship') : null;

  // ---- the clock on the wall of HubShip ----
  const ahead = (ms) => { const p = Object.fromEntries((clock ??= new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })).formatToParts(ms).map((q) => [q.type, Number(q.value)])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(ms / MIN) * MIN; };
  const fromLocal = (local) => local - ahead(local - ahead(local)), begins = (ms) => fromLocal(Math.floor((ms + ahead(ms)) / DAY) * DAY), next = (d) => ends.get(d) ?? ends.set(d, begins(d + 1.2 * DAY)).get(d), now = () => Date.now() + skew;
  const day0 = () => { const n = now(); if (n < today[0] || n >= today[1]) { const d = begins(n); today = [d, next(d)]; } return today[0]; };
  /** A period by its name. f and u: what was filled in, when it is a period of one's own. */
  function span(name, f, u) {
    const d = day0(), n = now();
    if (name === 'hour') return { from: n - HOUR, to: n + MIN };
    if (name === 'yesterday') return { from: begins(d - 1), to: d };
    const back = (k) => begins(d - k * DAY + DAY / 4), first = (k) => { const l = new Date(d + ahead(d)); return fromLocal(Date.UTC(l.getUTCFullYear(), l.getUTCMonth() + k, 1)); };
    if (name === 'lastWeek') return { from: back(7), to: d }; if (name === 'lastMonth') return { from: first(-1), to: first(0) }; if (name === 'thisMonth' || name === 'year') return { from: first(name === 'year' ? -11 : 0), to: today[1] };
    if (name === 'week' || name === 'month') return { from: back(name === 'week' ? 6 : 29), to: n + MIN };
    if (name === 'range') { const to = u ? fromLocal(Date.parse(u + 'Z')) : n + MIN; return { from: f ? fromLocal(Date.parse(f + 'Z')) : begins(to - 1), to }; }
    return { from: d, to: today[1] };
  }
  /** What a graph or a list is about. of: the devices, or null; only: the fields, or null; not: those that are hidden. */
  function want({ id, channel, of = null, where = [], card, key, only = null, not = [] }, name, f, u) {
    const s = span(name, f, u), days = [], last = day0(); for (let d = begins(s.from); d < s.to && d <= last; d = next(d)) days.push(d);
    return { id, channel, of, where, card, only, not, base: key ?? `${id}|${of ? of.join(',') : ''}`, ...s, days, kind: s.to - s.from <= 2.1 * DAY ? 'raw' : s.to - s.from <= 14.1 * DAY ? 15 : 60 };
  }

  // ---- what is held ----
  const at = (base, kind, day) => `${base}/${kind}/${day}`, current = (b) => !b.stale && b.at >= from, grows = (d) => next(d) + HOUR > now();
  /** Where the values of this day can be taken from, the best first. Conditions can be looked at again only in the records themselves. */
  const sources = (w, d) => {
    const whole = w.kind === 'raw' || grows(d) || d < w.from || next(d) > w.to, bases = w.of && w.card === undefined ? [w.base, `${w.id}|`] : [w.base];
    return [...(w.where.length && !whole ? FINER[w.kind].slice(0, -1).map((k) => [w.base + JSON.stringify(w.where), k]) : []), ...(whole || w.where.length ? ['raw'] : FINER[w.kind]).flatMap((k) => bases.map((b) => [b, k]))];
  };
  const find = (w, d) => { for (const [b, k] of sources(w, d)) { const x = held.get(at(b, k, d)); if (x) return x; } return null; };
  const hold = (b) => { held.set(at(b.base, b.kind, b.day), b); return b; };

  // ---- on the disk of this browser ----
  const answer = (q) => new Promise((ok, no) => { q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
  const open = () => new Promise((ok) => { try { const q = indexedDB.open('hubship', 1); q.onupgradeneeded = () => q.result.createObjectStore('days'); q.onsuccess = () => { q.result.onversionchange = () => q.result.close(); ok(q.result); }; q.onerror = q.onblocked = () => ok(null); } catch { ok(null); } });
  /** Without a disk, or with a full one, everything goes on: it is read from the server again. */
  const onDisk = async (mode, work) => { if (!disk) return null; try { const x = disk.transaction('days', mode), end = new Promise((ok, no) => { x.oncomplete = ok; x.onabort = () => no(x.error); }), r = await work(x.objectStore('days')); if (mode === 'readwrite') await end; return r; } catch (e) { if (e?.name === 'QuotaExceededError') await wipe(); return null; } };
  const wipe = () => (disk ? new Promise((ok) => { try { const x = disk.transaction('days', 'readwrite'); x.objectStore('days').clear(); x.oncomplete = x.onabort = ok; } catch { ok(); } }) : null);
  async function load(w, base, kind, days) {
    const some = days.filter((d) => !held.has(at(base, kind, d))); if (!some.length) return;
    const key = (d) => [good, base, String(kind), d], where = base !== w.base && base !== `${w.id}|`;
    for (const b of (await onDisk('readonly', (s) => answer(s.getAll(IDBKeyRange.bound(key(Math.min(...some)), key(Math.max(...some))))))) ?? []) if (!held.has(at(base, kind, b.day))) hold({ ...b, base, kind, where, end: next(b.day), channel: w.channel, of: base === `${w.id}|` ? null : w.of });
  }
  const save = async (list) => { if (!list.length || !good) return; for (const b of list) b.dirty = false; await onDisk('readwrite', (s) => { for (const b of list) s.put({ day: b.day, at: b.at, rows: b.rows, count: b.count }, [good, b.base, String(b.kind), b.day]); }); };
  const flush = () => save([...held.values()].filter((b) => b.dirty && !b.stale));
  /** Takes away what does not count any more: another person, another time zone, a channel that is gone. */
  const prune = (ok) => onDisk('readwrite', async (s) => { for (const k of await answer(s.getAllKeys())) if (!ok(k[0], k[1])) s.delete(k); });
  async function begin(g, z, n) { if (z !== zone) { zone = z; clock = null; ends = new Map(); } today = [0, 0]; skew = n - Date.now(); if (g !== good) { held.clear(); good = g; } disk ??= await open(); await prune((k) => k === good); }
  async function forget(tell = true) { held.clear(); good = null; disk ??= await open(); await wipe(); if (tell) others?.postMessage('forget'); }
  if (others) others.onmessage = () => { held.clear(); };

  // ---- asking for what is missing ----
  /** Sees to it that all of this is held and up to date. once: a long answer may stop in the middle; then it gives back false. */
  async function need(wants, once = false) {
    for (;;) {
      const asks = new Map();
      for (const w of wants) {
        const left = new Set(w.days); for (const kind of FINER[1440]) for (const base of new Set(w.days.flatMap((d) => sources(w, d)).filter((s) => s[1] === kind).map((s) => s[0]))) { const l = [...left].filter((d) => sources(w, d).some((s) => s[0] === base && s[1] === kind)); await load(w, base, kind, l); for (const d of l) if (held.has(at(base, kind, d))) left.delete(d); }
        for (const d of w.days) {
          const b = find(w, d); if (b && current(b)) { if (b.kind !== w.kind && sources(w, d)[0][1] === w.kind && !w.where.length) await save([hold(steps(b, w.kind))]); continue; }
          const [base, kind] = b ? [b.base, b.kind] : sources(w, d)[0], key = base + '/' + kind;
          if (!asks.has(key)) asks.set(key, { base, kind, w, where: base !== w.base && base !== `${w.id}|`, of: base === `${w.id}|` ? null : w.of, days: new Map() }); asks.get(key).days.set(d, b?.at ?? 0);
        }
      }
      if (!asks.size) return true;
      if (await get([...asks.values()])) return true; if (once) return false;
    }
  }
  /** One question for all of them. True when nothing is left to ask. */
  async function get(asks) {
    const heard = [], fresh = [], parts = new Map(); flying.add(heard); let when = 0, whole = false, rest = '';
    try {
      const res = await read({ good, asks: asks.map(({ w, of, where, kind, days }) => ({ ...(w.card !== undefined ? { card: w.card } : { channel: w.channel, of, where: where ? w.where : [] }), kind, days: [...days] })) }), r = res.body.pipeThrough(new TextDecoderStream()).getReader();
      const line = (m) => {
        if (m.good !== undefined) { when = m.at; if (m.good !== good) { held.clear(); good = m.good; } return; } // a backup was put back: nothing that was held counts
        if (m.done) { whole = true; return; } if (m.rest) return;
        const x = asks[m.a], k = at(x.base, x.kind, m.d), rows = parts.get(k) ?? parts.set(k, []).get(k); for (const y of m.r ?? m.s) rows.push(y); if (m.end === undefined) return; parts.delete(k); x.days.delete(m.d);
        const was = held.get(k), all = m.end > m.d && was ? [...was.rows.filter((y) => y[0] < m.end), ...rows] : rows; if (x.kind === 'raw') all.sort((a, b) => a[0] - b[0] || (a[1] ?? '').localeCompare(b[1] ?? ''));
        fresh.push(hold({ base: x.base, kind: x.kind, where: x.where, channel: x.w.channel, of: x.of, day: m.d, end: next(m.d), at: when, rows: all, count: m.count }));
      };
      for (;;) { const { done, value } = await r.read(); if (value) { const l = (rest + value).split('\n'); rest = l.pop(); for (const y of l) line(JSON.parse(y)); } if (done) break; }
      if (whole) for (const x of asks) for (const d of x.days.keys()) { const b = held.get(at(x.base, x.kind, d)); if (b && b.at < when) { b.at = when; b.stale = false; } } // nothing new there
      for (const m of heard) for (const b of held.values()) apply(b, m);
      await save(fresh.filter((b) => !b.stale)); return whole;
    } finally { flying.delete(heard); }
  }

  // ---- what arrives ----
  const deaf = () => { from = Infinity; }; // the line is cut: what arrives now is not heard
  function hear(m) { if (!m.records) { from = m.at; return; } for (const f of flying) f.push(m); for (const r of m.records) if (r.device) names[r.device] = r.name; for (const b of held.values()) apply(b, m); }
  function apply(b, m) {
    if (m.at <= b.at) return; const ok = current(b); let touched = false;
    for (const x of m.again ?? []) if (x.channel === b.channel && x.to >= b.day && x.from < b.end) b.stale = true; // more than the line could carry, or taken away: to be asked for
    for (const r of m.records) {
      if (r.channel !== b.channel || r.time < b.day || r.time >= b.end || (b.of && !b.of.includes(r.device))) continue; touched = true;
      if (b.kind === 'raw') { const l = b.rows, row = [r.time, r.device, r.data]; let i = l.length; while (i && l[i - 1][0] > r.time) i--; let j = i; while (j && l[j - 1][0] === r.time && l[j - 1][1] !== r.device) j--; if (j && l[j - 1][0] === r.time) l[j - 1] = row; else l.splice(i, 0, row); } else if (r.again || b.where || !ok) b.stale = true; else add(b, r.time, r.device, r.data);
    }
    if (touched) { b.dirty = true; if (ok && !b.stale) b.at = m.at; }
  }
  const number = (v) => (typeof v === 'boolean' ? Number(v) : typeof v === 'number' ? v : null);
  /** Steps: [device, field, which step of the day, how many, sum, lowest, highest, the first one's time in the day]. */
  function add(b, time, device, data, index) {
    b.count[device] = (b.count[device] ?? 0) + 1;
    for (const [f, v0] of Object.entries(data)) { const v = number(v0); if (v === null) continue; const i = b.kind === 1440 ? 0 : Math.floor((time - b.day) / (b.kind * MIN)), k = `${device} ${i} ${f}`, s = index ? index.get(k) : b.rows.find((x) => x[0] === device && x[1] === f && x[2] === i); if (!s) { const x = [device, f, i, 1, v, v, v, time - b.day]; b.rows.push(x); index?.set(k, x); } else { s[3]++; s[4] += v; if (v < s[5]) s[5] = v; if (v > s[6]) s[6] = v; } }
  }
  function steps(b, kind) { // coarser ones, out of finer ones: nothing has to be asked for
    const out = { base: b.base, kind, where: b.where, channel: b.channel, of: b.of, day: b.day, end: b.end, at: b.at, rows: [], count: {} }, index = new Map();
    if (b.kind === 'raw') for (const r of b.rows) add(out, r[0], r[1], r[2], index);
    else { out.count = { ...b.count }; for (const x of b.rows) { const i = kind === 1440 ? 0 : Math.floor((x[2] * b.kind) / kind), k = `${x[0]} ${i} ${x[1]}`, s = index.get(k); if (!s) { const y = [x[0], x[1], i, ...x.slice(3)]; out.rows.push(y); index.set(k, y); } else { s[3] += x[3]; s[4] += x[4]; s[5] = Math.min(s[5], x[5]); s[6] = Math.max(s[6], x[6]); } } }
    return out;
  }

  // ---- giving out ----
  const fitting = (w) => (r) => r[0] >= w.from && r[0] < w.to && (!w.of || w.of.includes(r[1])) && w.where.every((c) => fits(r[2][c.field], c));
  const among = (w, d) => { const b = find(w, d); return !b ? 0 : b.kind === 'raw' ? b.rows.filter(fitting(w)).length : Object.entries(b.count).reduce((n, [k, c]) => n + (!w.of || w.of.includes(k === 'null' ? null : k) ? c : 0), 0); };
  /** For a graph: a line for each field of each device. Few records are drawn as they are; many as steps, about 360 in all.
   *  A long period is cut the same way whether a day is held as its records or in steps. */
  function series(w) {
    const unit = w.kind === 'raw' ? 1 : w.kind * MIN, width = Math.max(1, Math.ceil((w.to - w.from) / 360 / unit) * unit), lines = new Map(); let count = 0;
    const put = (device, f, time, middle, n, sum, lo, hi) => {
      if ((w.only && !w.only.includes(f)) || w.not.includes(f)) return; const k = f + '\u0000' + device; let l = lines.get(k); if (!l) lines.set(k, l = { field: f, device, raw: w.kind === 'raw' ? [] : null, steps: new Map() });
      if (l.raw) { if (l.raw.length >= 720) l.raw = null; else l.raw.push([time, sum]); } const i = Math.floor((middle - w.from) / width), s = l.steps.get(i); if (!s) l.steps.set(i, [n, sum, lo, hi, time]); else { s[0] += n; s[1] += sum; if (lo < s[2]) s[2] = lo; if (hi > s[3]) s[3] = hi; }
    };
    for (const d of w.days) {
      const b = find(w, d), middle = (i) => d + (i + 0.5) * b.kind * MIN; if (!b) continue;
      if (b.kind === 'raw') { const ok = fitting(w); for (const r of b.rows) if (ok(r)) { count++; const m = unit === 1 ? r[0] : d + (Math.floor((r[0] - d) / unit) + 0.5) * unit; for (const f in r[2]) { const v = number(r[2][f]); if (v !== null) put(r[1], f, r[0], m, 1, v, v, v); } } }
      else { count += among(w, d); for (const x of b.rows) if (!w.of || w.of.includes(x[0])) put(x[0], x[1], x[3] === 1 ? d + x[7] : middle(x[2]), middle(x[2]), x[3], x[4], x[5], x[6]); }
    }
    const points = (l) => { if (l.raw) return l.raw; const all = [...l.steps].sort((a, b) => a[0] - b[0]), single = all.every(([, s]) => s[0] === 1); return all.map(([i, s]) => (single ? [s[4], s[1]] : [s[0] === 1 ? s[4] : w.from + (i + 0.5) * width, s[1] / s[0], s[2], s[3]])); };
    return { count, from: w.from, to: w.to, lines: [...lines.values()].sort((a, b) => Number(a.device?.slice(1) ?? 0) - Number(b.device?.slice(1) ?? 0)).map((l) => ({ field: l.field, device: l.device, points: points(l) })) };
  }
  /** For a table (sheet.js): its lines, and what was added up for them. rows: 'hour' | 'day' | 'month'. */
  const lined = (w, rows) => ({ ...w, kind: rows === 'hour' ? 60 : 1440 });
  function parts(w, rows) {
    const steps = [], out = [], text = (ms) => new Date(ms + ahead(ms)).toISOString().slice(0, { hour: 16, day: 10, month: 7 }[rows]).replace('T', ' '), n = now();
    for (const d of w.days) {
      const t = text(d); if (rows !== 'hour' && (rows === 'day' || steps.at(-1)?.[1] !== t)) steps.push([d, t]); const line = steps.at(-1)?.[0], of = (i) => (rows === 'hour' ? d + i * HOUR : line);
      if (rows === 'hour') for (let x = d; x < next(d) && x <= n && x < w.to; x += HOUR) if (x + HOUR > w.from) steps.push([x, text(x)]);
      const b = find(w, d); if (!b) continue; if (b.kind === 'raw') { const ok = fitting(w); for (const r of b.rows) if (ok(r)) for (const f in r[2]) { const v = number(r[2][f]); if (v !== null && !w.not.includes(f)) out.push([of(Math.floor((r[0] - d) / HOUR)), r[1], f, 1, v, v, v]); } }
      else for (const x of b.rows) if ((!w.of || w.of.includes(x[0])) && !w.not.includes(x[1])) out.push([of(Math.floor((x[2] * b.kind) / 60)), x[0], x[1], x[3], x[4], x[5], x[6]]);
    }
    return { steps, parts: out };
  }
  /** The newest records, n at most. Which days to read is known from what the graph holds. more: there are older ones. */
  async function newest(w, n) {
    const days = [], out = []; let sure = 0, more = false; for (const d of [...w.days].reverse()) { const c = among(w, d); if (!c) continue; if (sure >= n) { more = true; break; } days.push(d); sure += c; }
    const r = { ...w, kind: 'raw', days }, ok = fitting(w); await need([r], true);
    for (const d of days) { const b = find(r, d); if (!b) { more = true; break; } for (let i = b.rows.length; i--;) if (ok(b.rows[i])) { if (out.length >= n) { more = true; break; } out.push(b.rows[i]); } }
    return { records: out, more };
  }
  /** When the page changes: what is held in memory does not grow without end. It is on the disk. */
  const tidy = async () => { let n = 0; for (const b of held.values()) n += b.rows.length; if (n > ROOM) { await flush(); held.clear(); } };
  const size = async () => (await navigator.storage?.estimate?.().catch(() => null))?.usage ?? null;
  return { begin, forget, prune, want, lined, need, series, parts, newest, hear, deaf, flush, tidy, size, names, now, current: (w) => w.days.every((d) => { const b = find(w, d); return b && current(b); }), day: day0 };
}
