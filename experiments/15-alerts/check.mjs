// node check.mjs   Thirty made-up days for each case, always the same ones. What does each way of judging tell, and miss?
import { writeFileSync } from 'node:fs';
import { judge, silence } from './judge.mjs';

/** The same "random" numbers every time. */
const dice = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const bell = (r) => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());
const DAY = 86400, DAYS = 30, STEP = 60;

// Each case gives values once a minute, and the times that really were trouble: [from, to].
const CASES = {
  fridge: { // 4 degrees, line at 8. The door is opened 40 times a day: 1 to 3 minutes of warm air. Trouble: 4 times it really warms up.
    line: { above: 8 }, back: 1,
    make(r) {
      const v = [], real = [5, 11, 18, 26].map((d) => [d * DAY + 50000, d * DAY + 50000 + 5400]);
      let door = 0;
      for (let t = 0; t < DAYS * DAY; t += STEP) {
        const h = (t % DAY) / 3600;
        if (h > 9 && h < 21 && r() < 40 / 720) door = 1 + Math.floor(r() * 3);
        const bad = real.find(([a, b]) => t >= a && t < b);
        v.push(4 + bell(r) * 0.3 + (door > 0 ? 5.5 : 0) + (bad ? Math.min(8, (t - bad[0]) / 200) : 0));
        door--;
      }
      return { v, real };
    },
  },
  house: { // A greenhouse on sunny days creeps up to the line of 32 and stays about there. Trouble: 5 days it goes well over.
    line: { above: 32 }, back: 1,
    make(r) {
      const v = [], hot = [4, 9, 15, 16, 24], real = [];
      for (let d = 0; d < DAYS; d++) {
        const top = hot.includes(d) ? 37 : 28 + r() * 4;
        let from = null;
        for (let t = 0; t < DAY; t += STEP) {
          const x = 15 + (top - 15) * Math.max(0, Math.sin(((t / 3600 - 6) / 12) * Math.PI));
          if (hot.includes(d)) { if (x > 32 && from === null) from = t; if (x <= 32 && from !== null) { real.push([d * DAY + from, d * DAY + t]); from = null; } }
          v.push(x + bell(r) * 0.4);
        }
      }
      return { v, real };
    },
  },
  pump: { // Pressure must stay above 2. A worn valve makes it flutter for an hour on one day; twice it truly drops.
    line: { below: 2 }, back: 0.3,
    make(r) {
      const v = [], real = [[8 * DAY + 30000, 8 * DAY + 33600], [21 * DAY + 4000, 21 * DAY + 9000]], flutter = [14 * DAY + 40000, 14 * DAY + 43600];
      for (let t = 0; t < DAYS * DAY; t += STEP) v.push(real.some(([a, b]) => t >= a && t < b) ? 0.5 + bell(r) * 0.1 : t >= flutter[0] && t < flutter[1] ? (Math.floor(t / 420) % 2 ? 1.4 : 2.8) : 3 + bell(r) * 0.15);
      return { v, real };
    },
  },
};
const WAYS = {
  'the line only': () => ({}),
  'comes back further (back)': (c) => ({ back: c.back }),
  'must last 5 min (hold)': () => ({ hold: 300 }),
  'hold 5 min + back': (c) => ({ hold: 300, back: c.back }),
  'hold 5 min + back + calm 5 min': (c) => ({ hold: 300, back: c.back, calm: 300 }),
  'hold 5 min, back only for the end': (c) => ({ hold: 300, back: c.back, late: true }),
  'the same + calm 5 min': (c) => ({ hold: 300, back: c.back, late: true, calm: 300 }),
  'hold 15, back for the end, calm 5': (c) => ({ hold: 900, back: c.back, late: true, calm: 300 }),
  'hold 5 + back + calm, 3 an hour': (c) => ({ hold: 300, back: c.back, calm: 300, quiet: 3 }),
  'and again every hour': (c) => ({ hold: 300, back: c.back, calm: 300, quiet: 3, again: 3600 }),
  'hold 15 min + back + calm 5 min': (c) => ({ hold: 900, back: c.back, calm: 300 }),
};
const out = {};
for (const [name, c] of Object.entries(CASES)) {
  const { v, real } = c.make(dice(name.length * 7919));
  console.log(`\n${name}: ${real.length} times real trouble in ${DAYS} days`);
  for (const [way, options] of Object.entries(WAYS)) {
    const j = judge({ ...c.line, ...options(c) }), said = [];
    v.forEach((x, i) => { const now = i * STEP; for (const s of j.value(now, x)) said.push([now, s]); });
    const alerts = said.filter(([, s]) => s === 'alert').map(([t]) => t);
    const found = real.map(([a, b]) => alerts.find((t) => t >= a - 600 && t < b)).map((t, i) => (t === undefined ? null : Math.max(0, t - real[i][0]) / 60));
    const needless = alerts.filter((t) => !real.some(([a, b]) => t >= a - 600 && t < b + 600)).length;
    const row = { told: said.length, alerts: alerts.length, needless, missed: found.filter((f) => f === null).length, lateMin: Math.max(...found.filter((f) => f !== null)) };
    (out[name] ??= {})[way] = row;
    console.log(`  ${way.padEnd(34)} told ${String(row.told).padStart(5)}  needless alerts ${String(needless).padStart(5)}  missed ${row.missed}  latest found after ${Math.round(row.lateMin)} min`);
  }
}

// Silence: a device that should speak every `every` seconds, on a line that loses messages now and then, and drops
// out for minutes a few times a week. Trouble: it dies twice. How long to wait before saying so?
console.log('\nsilence: one message a minute or one every 10 minutes, 30 days, dead twice');
for (const [every, label] of [[60, 'each minute'], [600, 'each 10 min']]) {
  for (const loss of [0.01, 0.1]) {
    for (const times of [1.5, 2, 3, 5, 10]) {
      const r = dice(4242), s = silence({ after: every * times }), dead = [[10 * DAY, 10 * DAY + 7200], [20 * DAY, 20 * DAY + 7200]], said = [];
      let out4 = 0;
      for (let t = 0; t < DAYS * DAY; t += 30) {
        if (r() < 5 / (7 * 2880)) out4 = t + 60 + r() * 540; // the network drops out: 1 to 10 minutes
        for (const w of s.step(t)) said.push([t, w]);
        if (t % every === 0 && t >= out4 && r() >= loss && !dead.some(([a, b]) => t >= a && t < b)) for (const w of s.heard(t)) said.push([t, w]);
      }
      const silent = said.filter(([, w]) => w === 'silent').map(([t]) => t), found = dead.map(([a, b]) => silent.find((t) => t >= a - every * times && t < b));
      const row = { needless: silent.length - found.filter((f) => f !== undefined).length, missed: found.filter((f) => f === undefined).length, afterMin: (every * times) / 60 };
      (out.silence ??= {})[`${label}, loss ${loss * 100}%, x${times}`] = row;
      console.log(`  ${label}, ${String(loss * 100).padStart(2)}% lost, wait ${String(times).padStart(3)} times: needless ${String(row.needless).padStart(4)}  missed ${row.missed}  known after ${row.afterMin} min`);
    }
  }
}

// The judge must not depend on values coming in: an alert that waits is told by the clock alone.
const j = judge({ above: 30, hold: 300 });
j.value(0, 40);
const alone = j.due() === 300 && j.step(299).length === 0 && j.step(300)[0] === 'alert';
console.log(`\ntold by the clock when no more values come: ${alone ? 'yes' : 'NO'}`);
writeFileSync(new URL('result.json', import.meta.url), JSON.stringify(out, null, 1));
process.exit(alone ? 0 : 1);
