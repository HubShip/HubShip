// Tables (core/src/sheet.js, core/src/reports.js): against a plain sum of the same records, the same in the browser and here, as a
// CSV, for a program and an AI, and kept by an Automation.
//   node --test test/reports.test.mjs        SEED=<number> repeats one walk
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fits } from '../core/src/rules.js';
import { store } from '../core/src/screen/store.js';
import { heads, sheet } from '../core/src/sheet.js';
import { next, period, PERIODS, show } from '../core/src/time.js';
import { get, post, start, stopAll, until } from './local.mjs';
after(stopAll); delete globalThis.BroadcastChannel; let hub, key, d = []; const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, iso = (ms) => new Date(ms).toISOString(), now = Date.now(), ZONE = 'America/New_York'; // the clocks change there
let seed = Number(process.env.SEED) || Math.floor(Math.random() * 1e6); console.log('# SEED=' + seed); const dice = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; }, all = [];
before(async () => {
  hub = await (await start()).open(); await hub.call('options', { zone: ZONE }); key = await hub.key('look');
  for (const id of ['a', 'b', 'c']) d.push((await post(hub.connect, { id })).data.url); await hub.call('devices/d1', { tags: ['up', 'warm'] }); await hub.call('devices/d2', { tags: ['up'] });
  for (const [i, url] of d.entries()) { const list = Array.from({ length: 2000 }, () => ({ time: iso(now - dice(95 * 24 * 60) * MIN - i), data: { temp: dice(400) / 10, ...(dice(2) ? { on: dice(2) === 1 } : {}), ...(dice(3) ? {} : { kwh: dice(1000) / 1000, note: 'n' }) } })); const own = new Map(list.map((r) => [r.time, r])); for (const r of own.values()) all.push({ ...r, device: `d${i + 1}` }); await post(url + '/home', list); }
});
const view = async (q) => { const r = await get(`${key}/channels/home/table?${q}`); assert.equal(r.status, 200, JSON.stringify(r.data)); return r.data; };
/** The same, in the plainest way there is. */
function plain({ rows, across, fields, how, from, to, tags }) {
  const cut = { hour: 13, day: 10, month: 7 }[rows], line = (t) => show(Date.parse(t), ZONE).slice(0, cut).replace('T', ' ') + (rows === 'hour' ? ':00' : ''), of = { d1: ['up', 'warm'], d2: ['up'], d3: [] }, cells = {};
  for (const r of all) { const t = Date.parse(r.time); if (t < from || t >= to) continue; for (const f of fields) { const v = typeof r.data[f] === 'boolean' ? Number(r.data[f]) : r.data[f]; if (typeof v !== 'number') continue; for (const w of across === 'device' ? [r.device] : across === 'tag' ? of[r.device].filter((x) => tags.includes(x)) : ['']) (cells[`${line(r.time)}|${w}|${f}`] ??= []).push(v); } }
  return (time, c) => { const l = cells[`${time}|${c.device ?? c.tag ?? ''}|${c.field}`] ?? [], s = l.reduce((a, b) => a + b, 0); return c.how === 'count' ? l.length : !l.length ? null : c.how === 'sum' ? s : c.how === 'avg' ? s / l.length : Math[c.how](...l); };
}
const near = (a, b, words) => assert.ok(a === b || (a !== null && b !== null && Math.abs(a - b) < 1e-6), `${words}: ${a} ≠ ${b}`);

test('whatever goes down and across: it is what a plain sum of the records gives, and the browser comes to the same', async () => {
  const id = (await hub.get('channels')).channels[0].id, s = await hub.get('state'), kept = store(fits, async (body) => new Response((await hub.call('days', body)).data)); await kept.begin(s.good, s.zone, s.now); kept.hear({ at: 0 });
  for (const rows of ['hour', 'day', 'month']) for (const across of ['device', 'tag', 'field']) {
    const p = PERIODS[dice(PERIODS.length)], { from, to } = period(p, now, ZONE), fields = [['temp'], ['temp', 'on'], ['kwh']][dice(3)], how = [['avg'], ['max', 'min'], ['sum', 'count', 'avg']][dice(3)], words = `${rows} ${across} ${p} ${fields} ${how}`, want = plain({ rows, across, fields, how, from, to, tags: ['up', 'warm'] });
    const t = await view(`rows=${rows}&across=${across}&field=${fields}&how=${how}&period=${p}`); assert.ok(t.rows.length || ['today', 'yesterday'].includes(p), words); const times = t.rows.map((r) => r.time), twice = (x) => times.filter((y) => y === x).length > 1; // an hour that the clock shows twice has two lines
    for (const r of t.rows) if (!twice(r.time)) t.columns.forEach((c, i) => near(r.values[i], want(r.time, c), `${words} ${r.time}`)); assert.deepEqual(times, [...times].sort());
    const count = all.filter((r) => Date.parse(r.time) >= from && Date.parse(r.time) < to).length; if (rows === 'day' && count > 500) assert.equal(times.length, Math.round((to - Date.parse(all.map((r) => r.time).filter((x) => Date.parse(x) >= from).sort()[0])) / DAY + 0.499)); // no day is left out
    const w = kept.want({ id, channel: 'home' }, p), l = kept.lined(w, rows); await kept.need([l]); const { steps, parts } = kept.parts(l, rows), mine = sheet({ across, fields, how }, steps, parts, { d1: ['up', 'warm'], d2: ['up'] }, ['up', 'warm']);
    assert.deepEqual(mine.columns, t.columns.map(({ name, ...c }) => c), words); assert.deepEqual(mine.rows.map((r) => r[0]), times, words); for (const [i, r] of mine.rows.entries()) r.slice(1).forEach((v, k) => near(v, t.rows[i].values[k], `in the browser: ${words}`)); mine.all.forEach((v, k) => near(v, t.all[k], words));
  }
});

test('one device, a tag, a time of one\'s own; what is hidden is not in it; what cannot be read is refused', async () => {
  const from = now - 40 * DAY, to = now - 30 * DAY, t = await view(`rows=day&across=device&field=temp&device=d2&from=${from}&to=${to}`), want = plain({ rows: 'day', across: 'device', fields: ['temp'], from, to }); assert.deepEqual(t.columns, [{ device: 'd2', name: 'b', field: 'temp', how: 'avg' }]); for (const r of t.rows) near(r.values[0], want(r.time, t.columns[0]), r.time);
  assert.deepEqual((await view('rows=month&across=tag&tags=warm&field=temp&hours=100')).columns.map((c) => c.tag), ['warm']); assert.equal((await view('rows=month&field=temp&from=2000-01-01&to=2100-01-01')).rows.length >= 4, true); assert.deepEqual((await view('rows=day&field=nothing&hours=5')).rows, []);
  await hub.call('channels/home', { fields: { kwh: { hidden: true } } }); assert.deepEqual([...new Set((await view('rows=month&across=field&period=month')).columns.map((c) => c.field))].sort(), ['on', 'temp']); await hub.call('channels/home', { fields: { kwh: { hidden: false } } });
  for (const q of ['rows=week&hours=1', 'across=x&hours=1', 'how=median&hours=1', 'rows=day', 'period=ever']) assert.equal((await get(`${key}/channels/home/table?${q}`)).status, 400, q); assert.equal((await get(`${key}/channels/home/other?hours=1`)).status, 404);
  const ai = await hub.key('ai-look'), r = (await post(ai, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'look', arguments: { path: 'channels/home/table?rows=month&across=field&field=temp&period=year' } } })).data.result; assert.ok(!r.isError && JSON.parse(r.content[0].text).rows.length >= 3);
});

test('an Automation keeps the table of last month as a file, which only the console hands out', async () => {
  const then = [{ do: 'report', channel: 'home', rows: 'day', across: 'device', fields: ['temp'], how: ['avg', 'max'], period: 'lastMonth' }], a = (await hub.call('automations', { name: 'Month/end', when: { on: 'time', every: 'month', date: 1, at: '00:10' }, then })).data; assert.ok(a.id);
  const l = (await hub.get('automations')).automations.find((x) => x.id === a.id); assert.equal(show(l.next, ZONE).slice(8, 16), '01T00:10'); await hub.call(`automations/${a.id}/run`, {}); const [f] = await until(async () => { const { reports } = await hub.get('reports'); return reports.length && reports; });
  const p = period('lastMonth', Date.now(), ZONE), m = show(p.from, ZONE).slice(0, 7); assert.equal(f.name, `Month-end ${m}.csv`); const r = await hub.call('files/' + f.id), lines = r.data.replace('\uFEFF', '').trim().split('\r\n'); assert.equal(lines[0], 'time,a avg,a max,b avg,b max,c avg,c max'); assert.equal(lines.length - 1, Math.round((p.to - p.from) / DAY)); assert.ok(lines[1].startsWith(m + '-01,')); assert.match(r.headers.get('Content-Disposition'), /Month-end/);
  assert.deepEqual((await hub.get('files')).files, []); assert.match((await hub.get(`automations/${a.id}/runs`)).runs[0].did[0].file, /csv$/); for (const x of [{ period: 'ever' }, { rows: 'year' }, { channel: '' }, { how: [] }]) assert.equal((await hub.call('automations', { name: 'x', when: { on: 'time' }, then: [{ ...then[0], ...x }] })).status, 400); await hub.call(`files/${f.id}/remove`, {}); assert.deepEqual((await hub.get('reports')).reports, []);
});

test('a summary of many devices is written in one row, and is no sign of life', async () => {
  const t = now - 26 * HOUR; await post(d[2] + '/sum', [{ time: iso(t), data: { v: 1 } }]); await post(d[1] + '/sum', [{ time: iso(t), data: { v: 3 } }]); await hub.call('automations', { name: 'Sum', when: { on: 'time', every: 'day' }, then: [{ do: 'sum', channel: 'sum', every: 'day', how: ['avg'], into: 'sum_daily' }] }); const a = (await hub.get('automations')).automations.find((x) => x.name === 'Sum');
  const seen = async () => (await hub.get('devices')).devices.map((x) => x.seen), was = await seen(); await hub.call(`automations/${a.id}/run`, {}); const got = (await hub.call('channels/sum_daily/csv?hours=72')).data.trim().split('\r\n').slice(1).map((l) => l.split(',').slice(1)).sort(); if (show(t, ZONE).slice(0, 10) === show(Date.now() - DAY, ZONE).slice(0, 10)) assert.deepEqual(got, [['b', '3'], ['c', '1']]); assert.deepEqual(await seen(), was);
});

test('every month, on a day that not every month has; and what stands above the columns', () => {
  const on = (date, after, zone = 'Asia/Tokyo') => show(next({ every: 'month', date, at: '00:10' }, Date.parse(after), zone), zone).slice(0, 16); assert.equal(on(1, '2027-01-02T00:00:00Z'), '2027-02-01T00:10'); assert.equal(on(31, '2027-02-01T00:00:00Z'), '2027-02-28T00:10'); assert.equal(on(31, '2027-02-27T15:10:00Z'), '2027-03-31T00:10'); assert.equal(on(15, '2027-12-20T00:00:00Z'), '2028-01-15T00:10');
  const h = (c) => heads(c, (x) => x.toUpperCase(), (f) => `<${f}>`, (k) => k); assert.deepEqual(h([{ device: 'd1', field: 't', how: 'avg' }, { device: 'd2', field: 't', how: 'avg' }]), ['D1', 'D2']); assert.deepEqual(h([{ field: 't', how: 'avg' }, { field: 't', how: 'max' }]), ['<t> avg', '<t> max']); assert.deepEqual(h([{ tag: 'up', field: 't', how: 'avg' }, { tag: 'up', field: 'h', how: 'avg' }]), ['up <t>', 'up <h>']);
});
