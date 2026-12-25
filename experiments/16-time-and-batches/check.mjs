// node check.mjs   How should a device hand over what it measured while it was out of reach?
import { writeFileSync } from 'node:fs';
const out = {};
const dice = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };

// ---- 1. The form: how many bytes for a value, and how much fits into one message?
const T0 = 1798000000, r = dice(7);
const values = (n, series, step, jitter) => Array.from({ length: n }, (_, i) => ({ t: T0 + i * step + (jitter ? Math.floor(r() * 5) : 0), v: series.map(() => Math.round((20 + r() * 9) * 10) / 10) }));
const FORMS = {
  'one message each (today)': { make: (rows, s) => rows.map((x) => JSON.stringify({ t: x.t, points: Object.fromEntries(s.map((k, i) => [k, x.v[i]])) })).join('\n') },
  'rows [t, name, value]': { make: (rows, s) => JSON.stringify({ points: rows.flatMap((x) => s.map((k, i) => [x.t, k, x.v[i]])) }) },
  'by name [t, value]': { make: (rows, s) => JSON.stringify({ points: Object.fromEntries(s.map((k, i) => [k, rows.map((x) => [x.t, x.v[i]])])) }) },
  'one column of ages, one for each name': { make: (rows, s) => JSON.stringify({ ago: rows.map((x) => T0 + 1e5 - x.t), points: Object.fromEntries(s.map((k, i) => [k, rows.map((x) => x.v[i])])) }) },
  'a regular step (first age, step)': { regular: true, make: (rows, s) => JSON.stringify({ ago: 1e5, step: rows[1].t - rows[0].t, points: Object.fromEntries(s.map((k, i) => [k, rows.map((x) => x.v[i])])) }) },
};
console.log('1. bytes for one value, and hours of 10-minute values that fit in 4,000 and 16,000 bytes');
for (const series of [['temp'], ['temp', 'soil', 'light']]) {
  for (const [name, f] of Object.entries(FORMS)) {
    const rows = values(144, series, 600, !f.regular), size = Buffer.byteLength(f.make(rows, series)), each = size / (144 * series.length);
    let fits = [4000, 16000].map((max) => { let n = 0; while (Buffer.byteLength(f.make(values(n + 6, series, 600, !f.regular), series)) <= max && n < 6000) n += 6; return n / 6; });
    if (name.startsWith('one message')) fits = ['-', '-'];
    (out.forms ??= []).push({ series: series.length, name, bytes: Math.round(each * 10) / 10, hours4k: fits[0], hours16k: fits[1] });
    console.log(`  ${series.length} name(s)  ${name.padEnd(40)}${each.toFixed(1).padStart(6)} bytes   ${String(fits[0]).padStart(5)} h  ${String(fits[1]).padStart(5)} h`);
  }
}

// ---- 2. The time: how wrong is what is kept, for clocks that are wrong in different ways?
// A device measures every 10 minutes for 24 hours and then sends everything at once.
const span = 86400, sent = T0 + span, truth = Array.from({ length: 144 }, (_, i) => T0 + i * 600);
const CLOCKS = {
  'right': (t) => t,
  'five minutes slow': (t) => t - 300,
  'never set (counts from power-on)': (t) => t - T0 + 12,
  'runs 3% slow (deep sleep, no crystal)': (t) => T0 + (t - T0) * 0.97,
  'set right halfway, wrong before': (t) => (t < T0 + span / 2 ? t - T0 + 12 : t),
};
const uptime = { 'runs 3% slow (deep sleep, no crystal)': (t) => (t - T0) * 0.97 };
const SAYS = {
  'nothing: time of arrival': () => sent,
  'its clock, believed for 7 days (today)': (c, t) => (c(t) > sent - 7 * 86400 && c(t) <= sent + 300 ? c(t) : sent),
  'its clock, and its clock now': (c, t) => sent - (c(sent) - c(t)),
  'how long ago (by a counter that is never set)': (c, t, up) => sent - (up(sent) - up(t)),
  // The server knows when it last heard the device, and the device says how long it thinks that was: here T0.
  'how long ago, and how long since we last spoke': (c, t, up) => sent - (up(sent) - up(t)) * ((sent - T0) / (up(sent) - up(T0))),
};
console.log('\n2. the largest error in minutes');
for (const [clock, c] of Object.entries(CLOCKS)) {
  const up = uptime[clock] ?? ((t) => t - T0);
  const row = Object.fromEntries(Object.entries(SAYS).map(([way, say]) => [way, Math.round(Math.max(...truth.map((t) => Math.abs(say(c, t, up) - t))) / 6) / 10]));
  (out.clocks ??= {})[clock] = row;
  console.log(`  ${clock.padEnd(40)}${Object.values(row).map((v) => String(v).padStart(9)).join('')}`);
}
console.log(`  ${''.padEnd(40)}${Object.keys(SAYS).map((_, i) => `(${'abcde'[i]})`.padStart(9)).join('')}\n${Object.keys(SAYS).map((k, i) => `     (${'abcde'[i]}) ${k}`).join('\n')}`);

// ---- 3. Sent again because the answer was lost: what is kept twice, what is lost?
// 200 batches of 30 values; the answer is lost in 1 of 10, and the device sends the batch again, with what came since.
const KEEP = {
  'everything that comes': () => { const l = []; return { add: (b) => l.push(...b.rows), n: () => l.length }; },
  'a batch number only once': () => { const l = [], seen = new Set(); return { add: (b) => { if (!seen.has(b.id)) { seen.add(b.id); l.push(...b.rows); } }, n: () => l.length }; },
  'a running number for every row, and up to which it came': () => { let last = 0, n = 0; return { add: (b) => { for (const x of b.rows) if (x[2] > last) { last = x[2]; n++; } }, n: () => n }; },
  'one value for a source, name and second': () => { const m = new Map(); return { add: (b) => b.rows.forEach((x) => m.set(Math.floor(x[0]), x[1])), n: () => m.size }; },
};
console.log('\n3. sent again after a lost answer: 6,000 values were measured');
for (const [grow, label] of [[false, 'the same batch again'], [true, 'the same and what came since, as one batch']]) {
  for (const drift of [0, 1]) {
    const dr = dice(99), stores = Object.fromEntries(Object.entries(KEEP).map(([k, f]) => [k, f()]));
    let waiting = [], id = 0, t = T0, num = 0;
    for (let i = 0; i < 200; i++) {
      const rows = Array.from({ length: 30 }, () => [(t += 60), 1, ++num]);
      let tries = 0, batch = { id: ++id, rows: [...waiting, ...rows] };
      waiting = [];
      for (;;) {
        // An age is worked out anew each time it is sent, and may round to the next second.
        const said = { id: batch.id, rows: batch.rows.map(([a, v, n], k) => [a + (drift && (tries || k < batch.rows.length - 30) ? 1 : 0), v, n]) };
        for (const s of Object.values(stores)) s.add(said);
        if (dr() >= 0.1 || i === 199) break; // the answer got through
        if (grow) { waiting = batch.rows; break; }
        tries++;
      }
    }
    const row = Object.fromEntries(Object.entries(stores).map(([k, s]) => [k, s.n() - 6000]));
    (out.again ??= {})[`${label}${drift ? ', a second off' : ''}`] = row;
    console.log(`  ${label}${drift ? ', a second off' : ''}\n${Object.entries(row).map(([k, v]) => `     ${k.padEnd(58)} ${v > 0 ? '+' : ''}${v}`).join('\n')}`);
  }
}
writeFileSync(new URL('result.json', import.meta.url), JSON.stringify(out, null, 1));
