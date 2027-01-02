// Check 44, fourth part: a record that comes late goes into the middle of a row that is full. What happens to the rows behind it?
// Counted here only, without a database: changing a row writes 1, a new row 2 (the row and its index), changing where a row begins 2 (measured: check.mjs).
//   node overflow.mjs
const KB = 1024, SIZE = 57, MONTH = 43_200;
const WAYS = { 'push on to the next row (64)': { fill: 64, most: 64, push: true }, 'leave room (62), push on': { fill: 62, most: 64, push: true }, 'split at 64': { fill: 64, most: 64 }, 'let in up to 80, split': { fill: 64, most: 80 }, 'let in up to 128, split': { fill: 64, most: 128 } };
const base = () => Array.from({ length: MONTH }, (_, k) => k * 60); // one device, one a minute, thirty days
function rnd(seed) { return () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648); }
const CASES = {
  '10 % came late, anywhere': () => { const r = rnd(7); return Array.from({ length: MONTH / 10 }, () => Math.floor(r() * MONTH) * 60 + 1 + Math.floor(r() * 58)); },
  'as many again, anywhere': () => { const r = rnd(9); return Array.from({ length: MONTH }, () => Math.floor(r() * MONTH) * 60 + 1 + Math.floor(r() * 58)); },
  'five days were missing, and come in order': () => Array.from({ length: 7200 }, (_, k) => 20 * 86_400 + Math.floor(k * 0.008 * 1000) / 1000), // all between two records
};
for (const [name, late] of Object.entries(CASES)) {
  console.log(`\n${name}`);
  for (const [way, { fill, most, push }] of Object.entries(WAYS)) {
    const full = Math.floor(fill * KB / SIZE), top = Math.floor(most * KB / SIZE), rows = []; for (const t of base()) { const r = rows.at(-1); if (r && r.length < full) r.push(t); else rows.push([t]); }
    const before = rows.length, list = late(); let written = 0, worst = 0, splits = 0;
    for (const t of list) {
      let a = 0, b = rows.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (rows[m][0] <= t) a = m; else b = m - 1; } // the last row that begins before it
      const put = (r, x) => { let i = 0, j = r.length; while (i < j) { const m = (i + j) >> 1; if (r[m] < x) i = m + 1; else j = m; } r.splice(i, 0, x); }; put(rows[a], t); let w = 1, touched = 1;
      if (rows[a].length > top) {
        if (push) for (let k = a; rows[k].length > top; k++) { const x = rows[k].pop(); touched++; if (rows[k + 1]) { rows[k + 1].unshift(x); w += 2; } else { rows.push([x]); w += 2; } }
        else { rows.splice(a + 1, 0, rows[a].splice(Math.ceil(rows[a].length / 2))); w += 2; touched++; splits++; }
      }
      written += w; worst = Math.max(worst, touched);
    }
    console.log(`  ${way.padEnd(30)} written for one: ${(written / list.length).toFixed(2)} | most rows touched by one: ${String(worst).padStart(2)} | splits ${String(splits).padStart(3)} | rows ${before} -> ${rows.length} | fullest ${Math.round(Math.max(...rows.map((r) => r.length)) * SIZE / KB)} KB`);
  }
}
