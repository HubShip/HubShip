// What a browser keeps of what was collected (core/src/screen/store.js, core/src/days.js): it must always be what a browser that
// has just come would read, whatever happened in between, and it must not ask twice for the same.
//   node --test test/kept.test.mjs         SEED=<number> repeats one walk
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import WebSocket from 'ws';
import { fits } from '../core/src/rules.js';
import { store } from '../core/src/screen/store.js';
import { passkey, post, sleep, start, stopAll, until } from './local.mjs';
after(stopAll); delete globalThis.BroadcastChannel; // it would keep this process alive
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, iso = (ms) => new Date(ms).toISOString();

/** A page without a picture: the store, the line, and a count of what was handed out. */
async function page(hub, b = hub) {
  const x = { asked: 0, rows: 0 };
  x.kept = store(fits, async (body) => { const r = await b.call('days', body); if (r.status !== 200) throw new Error(r.data.error); x.asked++; for (const l of r.data.trim().split('\n')) { const m = JSON.parse(l); x.rows += (m.r ?? m.s ?? []).length; } return new Response(r.data); });
  x.enter = async () => { const s = await b.get('state'); await x.kept.begin(s.good, s.zone, s.now); }; await x.enter();
  x.listen = () => new Promise((ready) => { const ws = x.ws = new WebSocket(`${hub.console}api/live`.replace('http', 'ws'), { origin: hub.origin, headers: { Cookie: b.cookie?.() ?? '' } }); ws.on('message', (d) => { const m = JSON.parse(d); x.last = m; if (m.again) x.again = m.again; if (m.at !== undefined) x.kept.hear(m); if (m.at !== undefined && !m.records) ready(); }); ws.on('close', () => x.kept.deaf()); });
  x.cut = () => new Promise((done) => { x.ws.on('close', done); x.ws.terminate(); });
  x.look = async (about, ...period) => { const w = x.kept.want(about, ...period); if (!x.kept.current(w)) await x.kept.need([w]); const { from, to, ...s } = x.kept.series(w); return { ...s, newest: (await x.kept.newest(w, 30)).records }; };
  return x;
}
const same = (a, b, words) => { // averages are added up in another order: the last digit may differ
  const round = (s) => ({ ...s, lines: [...s.lines].sort((x, y) => (x.device + x.field).localeCompare(y.device + y.field)).map((l) => ({ ...l, points: l.points.map((p) => p.map((v) => Number(v.toPrecision(10)))) })) }); assert.deepEqual(round(a), round(b), words);
};

test('the same twice costs nothing; what arrives is added; what comes late, goes, or is put back is read again', async () => {
  const hub = await (await start()).open(); await hub.call('options', { zone: 'Asia/Tokyo' }); const now = Date.now(), d = []; for (const id of ['a', 'b']) d.push((await post(hub.connect, { id })).data);
  for (const [i, x] of d.entries()) await post(x.url + '/climate', Array.from({ length: 20 * 48 }, (_, k) => ({ time: iso(now - (k + 1) * 30 * MIN), data: { temp: 20 + i + (k % 7), on: k % 2 === 0, note: 'x' } })));
  const id = (await hub.get('channels')).channels[0].id, about = { id, channel: 'climate' }, me = await page(hub); await me.listen();
  const s = await me.look(about, 'month'); assert.equal(s.count, 1920); assert.deepEqual(s.lines.map((l) => [l.device, l.field]), [['d1', 'temp'], ['d1', 'on'], ['d2', 'temp'], ['d2', 'on']]); assert.equal(s.newest.length, 30);
  const was = { asked: me.asked, rows: me.rows }, nothing = (words) => assert.deepEqual({ asked: me.asked, rows: me.rows }, was, words);
  await me.look(about, 'month'); await me.look({ ...about, of: ['d2'] }, 'month'); await me.look(about, 'today'); await me.look({ ...about, where: [{ field: 'temp', op: '>', value: 24 }] }, 'today'); nothing('looked at again, one device of it, a shorter period, a condition');
  await post(d[0].url + '/climate', { temp: 50 }); await until(() => me.last?.records?.[0].data.temp === 50); assert.equal((await me.look(about, 'month')).newest[0][2].temp, 50); nothing('a value came on the line');
  const fresh = async (...x) => (await page(hub)).look(...x), right = async (words) => { for (const p of ['today', 'week', 'month']) same(await me.look(about, p), await fresh(about, p), `${words}: ${p}`); }; await right('after a value');

  await me.cut(); await post(d[1].url + '/climate', { temp: -5 }); me.rows = 0; await me.listen(); await me.look(about, 'month'); assert.ok(me.rows < 10, `only the last hour is read again: ${me.rows}`); await right('the line was cut for a while');
  await me.cut(); await post(d[1].url + '/climate', [{ time: iso(now - 5 * DAY), data: { temp: 99 } }]); me.rows = 0; await me.listen(); await me.look(about, 'month'); assert.ok(me.rows > 50 && me.rows < 400, `only that day is read again: ${me.rows}`); await right('a late one while nobody listened');
  await post(d[1].url + '/climate', [{ time: iso(now - 6 * DAY), data: { temp: 98 } }]); await until(() => me.last?.records?.[0].data.temp === 98); await right('a late one while the page was open');
  await post(d[1].url + '/climate', [{ time: iso(now - 6 * DAY), data: { temp: 97 } }]); await until(() => me.last?.records?.[0].data.temp === 97); await right('one that takes the place of another');
  await post(d[0].url + '/climate', Array.from({ length: 500 }, (_, k) => ({ time: iso(now - 3 * DAY - k * MIN), data: { temp: k % 9 } }))); await until(() => me.again); await right('more than one message can carry');
  await hub.call('automations', { name: 'old', when: { on: 'time', every: 'day', at: '03:00' }, then: [{ do: 'delete', channel: 'climate', days: 10 }] }); const a = (await hub.get('automations')).automations[0]; me.again = null; await hub.call(`automations/${a.id}/run`, {}); await until(() => me.again); await sleep(300); await right('old ones were taken away'); assert.ok((await me.look(about, 'month')).count < 1900);
  await post(d[0].url + '/climate', [{ time: iso(now - 12 * DAY), data: { temp: 1 } }]); await sleep(200); await right('a late one where all was taken away');
  await hub.call('options', { zone: 'America/New_York' }); await me.enter(); await right('another time zone'); await me.cut();
});

test('whatever happens, in any order: a page that was there all the time shows what a new one reads', async () => {
  let seed = Number(process.env.SEED) || Math.floor(Math.random() * 1e6); console.log('# SEED=' + seed); const dice = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const hub = await (await start()).open(); await hub.call('options', { zone: 'Asia/Tokyo' }); const d = []; for (const id of ['a', 'b', 'c']) d.push((await post(hub.connect, { id })).data.url + '/climate');
  const value = () => ({ temp: dice(40), ...(dice(3) ? { door: dice(2) === 0 } : {}), ...(dice(4) ? {} : { note: 'n' }) }); await post(d[0], { temp: 1 }); const now = Date.now(), id = (await hub.get('channels')).channels[0].id, about = { id, channel: 'climate' };
  const me = await page(hub); await me.listen(); let open = true; const views = [[about, 'today'], [about, 'yesterday'], [about, 'week'], [about, 'month'], [{ ...about, of: ['d2'] }, 'week'], [{ ...about, of: ['d1', 'd3'], where: [{ field: 'temp', op: '>=', value: 20 }] }, 'month'], [{ ...about, where: [{ field: 'door', op: '=', value: true }] }, 'week'], [about, 'hour'], [about, 'range', '2026-12-20T10:30', '2026-12-28T12:10']];
  for (let i = 0; i < 70; i++) {
    const what = dice(10), to = d[dice(3)];
    if (what < 3) await post(to, value());
    else if (what < 5) await post(to, [{ time: iso(now - dice(50) * MIN), data: value() }]);
    else if (what < 7) await post(to, Array.from({ length: 1 + dice(6) }, () => ({ time: iso(now - dice(30 * 24 * 12) * 5 * MIN), data: value() })));
    else if (what === 7) await post(to, Array.from({ length: 260 }, (_, k) => ({ time: iso(now - dice(20 * 24) * HOUR - k * MIN), data: value() })));
    else if (what === 9) { // put right, or put back
      const last = (await hub.get('channels/climate/fixes')).fixes.find((f) => !f.undone); if (last && !dice(3)) assert.equal((await hub.call('channels/climate/undo', { id: last.id })).status, 200);
      else { const from = now - dice(20 * 24) * HOUR, r = await hub.call('channels/climate/fix', { from, to: from + (1 + dice(72)) * HOUR, ...(dice(2) ? { of: ['d1'] } : {}), ...[{ do: '-', field: 'temp', value: 2 }, { do: 'empty', field: 'door' }, { do: 'remove', where: [{ field: 'temp', op: '<', value: 5 }] }][dice(3)] }); assert.ok([200, 400].includes(r.status), r.data.error); }
    }
    else if (what === 8) { if (open) await me.cut(); else await me.listen(); open = !open; }
    if (dice(2)) { const v = views[dice(views.length)]; if (open) await sleep(40); const [a, b] = [await me.look(...v), await (await page(hub)).look(...v)]; same(a, b, `step ${i}, ${v[1]}`); }
  }
  for (const v of views) same(await me.look(...v), await (await page(hub)).look(...v), 'at the end: ' + v[1]);
});

test('a day on which the clocks change, and values that are held as steps', async () => {
  const hub = await (await start()).open(); await hub.call('options', { zone: 'America/New_York' }); const from = Date.parse('2026-10-28T04:00:00Z'), list = Array.from({ length: 8 * 144 }, (_, k) => [from + k * 10 * MIN, k % 50]); // the 1st of November has 25 hours
  await post(hub.shared + '/x', list.slice(0, 600).map(([t, v]) => ({ time: iso(t), data: { v } }))); await post(hub.shared + '/x', list.slice(600).map(([t, v]) => ({ time: iso(t), data: { v } })));
  const id = (await hub.get('channels')).channels[0].id, me = await page(hub), s = await me.look({ id, channel: 'x' }, 'range', '2026-10-28T00:00', '2026-11-05T00:00'); const [{ points }] = s.lines;
  assert.equal(s.count, list.length); assert.ok(points.length > 250 && points.length < 400, String(points.length)); assert.equal(Math.max(...points.map((p) => p[3])), 49); assert.equal(Math.min(...points.map((p) => p[2])), 0); assert.ok(points.every((p, i) => !i || p[0] > points[i - 1][0]));
  const one = await me.look({ id, channel: 'x' }, 'range', '2026-11-01T00:00', '2026-11-02T00:00'); assert.equal(one.count, 150); assert.deepEqual(one.lines[0].points, list.filter(([t]) => t >= Date.parse('2026-11-01T04:00:00Z') && t < Date.parse('2026-11-02T05:00:00Z')));
});

test('who sees the dashboard only gets, and hears, what is on its cards', async () => {
  const hub = await (await start()).open(), d = []; for (const id of ['a', 'b']) d.push((await post(hub.connect, { id })).data.url); const me = passkey(), kens = passkey(), make = async (b, key, more) => b.call('passkey/finish', { ...more, ...key.create((await b.call('passkey/start', more)).data, hub.origin) });
  for (const u of d) await post(u + '/room', { temp: 1, secret: 2, note: 'words' }); await post(d[0] + '/other', { temp: 3 }); await hub.call('channels/room', { fields: { secret: { hidden: true } } }); await hub.call('cards', { channel: 'room', devices: ['d1'] }); await make(hub, me, { name: 'Mika' });
  const { code } = (await hub.call('people', { name: 'Ken', role: 'viewer' })).data, ken = hub.browser(); await make(ken, kens, { code }); const p = await page(hub, ken); await p.listen(); const heard = []; p.ws.on('message', (m) => heard.push(JSON.parse(m)));
  const { cards: [c] } = await ken.get('cards'), s = await p.look({ id: c.key.split('|')[0], channel: c.channel, of: c.of, key: c.key, card: c.id }, 'today'); assert.equal(s.count, 1); assert.deepEqual(s.newest.map((r) => [r[1], r[2]]), [['d1', { temp: 1 }]]);
  for (const u of d) await post(u + '/room', { temp: 5, secret: 6, note: 'w' }); await post(d[0] + '/other', { temp: 7 }); await until(() => heard.length); await sleep(300); assert.deepEqual(heard.map((m) => m.records.map((r) => [r.channel, r.device, r.data])), [[['room', 'd1', { temp: 5 }]]]);
  await hub.call('devices/d2', { tags: ['x'] }); await hub.call('cards', { channel: 'room', tags: ['x'] }); await post(d[1] + '/room', { temp: 8 }); await until(() => heard.length > 1); assert.deepEqual(heard.at(-1).records.map((r) => [r.device, r.data]), [['d2', { temp: 8 }]]); await p.cut();
});
