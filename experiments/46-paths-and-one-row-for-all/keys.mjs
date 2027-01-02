// Rows written and read: key (channel, device, start) as now, against (channel, start). Only sizes are kept; same rules as records.js (64 KB at the end, 128 KB in the middle).
const FULL = 65536, MOST = 131072, MIN = 60_000, DAY = 86_400_000, LINE = { now: 43, one: 46 };
class Table { constructor(size) { this.rows = []; this.size = size; this.written = 0; }
  put(times) { const R = this.rows; let i = 0; times.sort((a, b) => a - b);
    while (i < times.length) { const end = R.at(-1);
      if (!end || times[i] > end.last) { let row = end, touched = false; for (; i < times.length; i++) { if (!row || row.t.length * this.size + this.size > FULL) { row = { start: times[i], t: [] }; R.push(row); touched = false; } row.t.push(times[i]); row.last = times[i]; if (!touched) { this.written++; touched = true; } } break; }
      let lo = 0, hi = R.length; while (lo < hi) { const m = (lo + hi) >> 1; if (R[m].start <= times[i]) lo = m + 1; else hi = m; } const k = Math.max(0, lo - 1), row = R[k], next = k === R.length - 1 ? row.last + 1 : R[k + 1].start;
      let j = i; while (j < times.length && times[j] < next) j++; row.t.push(...times.slice(i, j)); i = j; row.t.sort((a, b) => a - b); row.start = row.t[0]; row.last = row.t.at(-1); this.written++;
      if (row.t.length * this.size > MOST) { const n = Math.round(row.t.length * this.size / FULL), each = Math.ceil(row.t.length / n), parts = []; for (let p = 0; p < row.t.length; p += each) { const t = row.t.slice(p, p + each); parts.push({ start: t[0], last: t.at(-1), t }); } R.splice(k, 1, ...parts); this.written += parts.length - 1; } } }
  read(from, to) { return this.rows.filter((r) => r.last >= from && r.start < to).length + 1; } }
function run(name, n, every, { batch = 0, days = 30 } = {}) {
  const now = new Map(Array.from({ length: n }, (_, d) => [d, new Table(LINE.now)])), one = new Table(LINE.one), sends = [];
  for (let d = 0; d < n; d++) { const off = Math.floor((d + .5) / n * every); let held = []; for (let t = off; t < days * DAY; t += every) { if (!batch) sends.push([t, d, [t]]); else { held.push(t); if (Math.floor((t + every) / batch) !== Math.floor(t / batch)) { sends.push([t + Math.floor(d / n * 3_600_000), d, held]); held = []; } } } }
  sends.sort((a, b) => a[0] - b[0]); let records = 0; for (const [, d, t] of sends) { records += t.length; now.get(d).put([...t]); one.put([...t]); }
  const end = days * DAY, sum = (f) => [...now.values()].reduce((a, x) => a + f(x), 0), W = sum((x) => x.written);
  const c = (a, b) => `${String(Math.round(a)).padStart(6)} → ${String(Math.round(b)).padEnd(6)}`;
  console.log(`${name}\n  records a day ${records / days} | written a day ${c(W / days, one.written / days)}| all, today ${c(sum((x) => x.read(end - DAY, end)), one.read(end - DAY, end))}| all, 30 days ${c(sum((x) => x.read(0, end)), one.read(0, end))}| one, today ${c(now.get(0).read(end - DAY, end), one.read(end - DAY, end))}| one, 30 days ${c(now.get(0).read(0, end), one.read(0, end))}`);
}
run('5 devices, each minute', 5, MIN); run('20 devices, each 5 minutes', 20, 5 * MIN); run('100 devices, each 10 minutes', 100, 10 * MIN); run('1000 devices, each hour', 1000, 60 * MIN);
run('69 devices, each minute (the free plan is used up)', 69, MIN); run('100 devices, each 10 minutes, sent together once an hour', 100, 10 * MIN, { batch: 60 * MIN }); run('100 devices, each 10 minutes, sent together once a day', 100, 10 * MIN, { batch: DAY });
// How long it takes to look for one device in everything.
const line = (i) => `${1767225600000 + i * 600},${i % 100}{"temp":21.5,"humidity":41}`; const text = Array.from({ length: 1400 }, (_, i) => line(i)).join('\n'); const t0 = performance.now(); let hit = 0; const ROWS = 2000;
for (let r = 0; r < ROWS; r++) { const s = (' ' + text).slice(1); for (let at = 0; at < s.length;) { const c = s.indexOf(',', at), b = s.indexOf('{', c), e = s.indexOf('\n', b), z = e < 0 ? s.length : e; if (s.slice(c + 1, b) === '7') { JSON.parse(s.slice(b, z)); hit++; } at = z + 1; } }
console.log(`one device of 100 looked for in ${ROWS} rows (${(ROWS * text.length / 1e6).toFixed(0)} MB): ${Math.round(performance.now() - t0)} ms, ${hit} found`);
