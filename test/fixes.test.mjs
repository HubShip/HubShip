// Putting right what was kept (core/src/fixes.js), what was there before, and fields that are hidden.
//   node --test test/fixes.test.mjs
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { passkey, post, get, start, stopAll, until } from './local.mjs';
after(stopAll); let hub; before(async () => { hub = await (await start()).open(); });
const MIN = 60_000, HOUR = 60 * MIN, iso = (ms) => new Date(ms).toISOString(), now = Date.now();
const csv = async (c, q = 'hours=10000') => (await hub.call(`channels/${c}/csv?${q}`)).data.replace('\uFEFF', '').trim().split('\r\n').map((l) => l.split(',')), values = async (...x) => (await csv(...x)).slice(1).map((l) => l.slice(1));
const fix = async (c, x, status = 200) => { const r = await hub.call(`channels/${c}/fix`, x); assert.equal(r.status, status, JSON.stringify(r.data)); return r.data; }, undo = (c, id) => hub.call(`channels/${c}/undo`, { id }), fixes = async (c) => (await hub.get(`channels/${c}/fixes`)).fixes;
const device = async (id) => { const { url } = (await post(hub.connect, { id })).data, d = (await hub.get('devices')).devices.find((x) => x.identifier === id); return { url, id: d.id }; };

test('one value: written anew, made empty, filled in; the record taken away; and each of them put back', async () => {
  const d = await device('one'), t = now - 30 * MIN; await post(d.url + '/air', [{ time: iso(t), data: { temp: 20.1, hum: 40 } }, { time: iso(t + MIN), data: { temp: 215, hum: 41 } }, { time: iso(t + 2 * MIN), data: { temp: -127, hum: 42 } }, { time: iso(t + 3 * MIN), data: { hum: 43 } }]);
  const was = await values('air'), a = await fix('air', { time: t + MIN, device: d.id, do: 'set', field: 'temp', value: 21.5 }); assert.equal(a.n, 1); assert.deepEqual((await values('air')).map((r) => r[1]), ['20.1', '21.5', '-127', '']);
  const b = await fix('air', { time: iso(t + 2 * MIN), device: d.id, do: 'empty', field: 'temp' }); assert.deepEqual((await values('air'))[2], ['one', '', '42']); // the other fields of the record stay
  const c = await fix('air', { time: t + 3 * MIN, device: d.id, do: 'set', field: 'temp', value: 22 }); assert.deepEqual((await values('air'))[3], ['one', '22', '43']);
  const last = async () => (await hub.get('channels')).channels.find((x) => x.name === 'air').last; assert.equal(await last(), t + 3 * MIN); const e = await fix('air', { time: t + 3 * MIN, device: d.id, do: 'remove' }); assert.equal((await values('air')).length, 3); assert.equal(await last(), t + 2 * MIN);
  const l = await fixes('air'); assert.deepEqual(l.map((f) => [f.id, f.do, f.was, f.value, f.n, f.who, f.of[0].name]), [[e.id, 'remove', undefined, undefined, 1, null, 'one'], [c.id, 'set', undefined, 22, 1, null, 'one'], [b.id, 'empty', -127, undefined, 1, null, 'one'], [a.id, 'set', 215, 21.5, 1, null, 'one']]);
  assert.equal((await undo('air', c.id)).status, 409); // the record it filled is gone: that comes back first
  for (const f of l) assert.equal((await undo('air', f.id)).status, 200); assert.deepEqual(await values('air'), was); assert.equal(await last(), t + 3 * MIN); assert.ok((await fixes('air')).every((f) => f.undone)); assert.equal((await undo('air', a.id)).status, 404);
  assert.deepEqual(await fix('air', { time: t, device: d.id, do: 'empty', field: 'temp' }).then(async (r) => { await undo('air', r.id); return values('air'); }), was); assert.equal((await fix('air', { time: t + 7, device: d.id, do: 'empty', field: 'temp' })).n, 0); assert.equal((await fixes('air')).length, 5); // nothing was changed: nothing is written down
});

test('many together: a period, devices, conditions; what was not a number stays; the newest of each device follows', async () => {
  const a = await device('a'), b = await device('b'), from = now - 5 * 24 * HOUR, list = (n) => Array.from({ length: 1000 }, (_, k) => ({ time: iso(from + k * 5 * MIN), data: { temp: k % 100 === 50 ? -127 : Number((20 + n + (k % 13) / 10).toFixed(1)), note: 'x' } }));
  await post(a.url + '/room', list(0)); await post(b.url + '/room', list(1)); const was = await csv('room'); await post(a.url + '/room', [{ time: iso(from + 5001 * MIN), data: { temp: 'broken' } }]); const all = await csv('room');
  const e = await fix('room', { from, to: from + 100 * 24 * HOUR, where: [{ field: 'temp', op: '=', value: -127 }], do: 'empty', field: 'temp' }); assert.equal(e.n, 20);
  const m = await fix('room', { from: from + 500 * 5 * MIN, to: from + 100 * 24 * HOUR, of: [a.id], do: '-', field: 'temp', value: 2 }); assert.equal(m.n, 495); // 5 were empty, one is a word
  const t = (r) => [r[0], r[1], r[2] === '-127' ? '' : r[1] === 'a' && Date.parse(r[0]) >= from + 2500 * MIN && r[2] !== 'broken' && r[2] !== 'temp' ? String(Number((r[2] - 2).toPrecision(12))) : r[2], r[3]]; assert.deepEqual(await csv('room'), all.map(t));
  const over = await fix('room', { from: from + 600 * 5 * MIN, to: from + 610 * 5 * MIN, of: [a.id], do: '*', field: 'temp', value: 10 }); assert.equal((await undo('room', m.id)).status, 409); assert.equal((await undo('room', e.id)).status, 200); // other values than those of the later ones
  const gone = await fix('room', { from, to: from + 100 * 24 * HOUR, of: [b.id], do: 'remove' }); assert.equal(gone.n, 1000); assert.ok((await values('room')).every((r) => r[0] === 'a')); assert.deepEqual((await hub.get(`devices/${b.id}`)).channels, []);
  await post(b.url + '/room', [{ time: iso(from), data: { temp: 5 } }]); for (const f of [gone, over, m]) assert.equal((await undo('room', f.id)).status, 200); assert.deepEqual(await csv('room'), all.map((r, i) => (i === 2 ? [r[0], 'b', '5', ''] : r))); assert.equal(was.length, 2001); // what came meanwhile stays
  const f = (await fixes('room')).find((x) => x.id === m.id); assert.deepEqual([f.do, f.field, f.value, f.n, f.of[0].name], ['-', 'temp', 2, 495, 'a']);
  for (const x of [{ do: 'x' }, { from, to: from, do: 'remove' }, { from, to: now, do: '-', field: 'temp', value: 'a' }, { from, to: now, do: '/', field: 'temp', value: 0 }, { from, to: now, do: 'empty', field: 'other' }, { from, to: now, do: 'set', field: 'temp' }, { from, to: now, do: 'remove', where: [{ field: 'temp' }] }]) await fix('room', x, 400); await fix('nowhere', { from, to: now, do: 'remove' }, 404);
});

test('very many go a part at a time, and come back the same; old records take their history along', async () => {
  const from = now - 20 * 24 * HOUR, text = 'y'.repeat(900); for (let p = 0; p < 9; p++) await post(hub.shared + '/big', Array.from({ length: 1000 }, (_, k) => ({ time: iso(from + (p * 1000 + k) * MIN), data: { v: p * 1000 + k, text } })));
  const col = async () => (await csv('big')).slice(1).map((r) => Number(r[2])), plain = Array.from({ length: 9000 }, (_, k) => k), still = () => until(async () => !(await fixes('big'))[0].going);
  const f = await fix('big', { from, to: now, do: '+', field: 'v', value: 0.5 }); assert.ok(f.going && f.n > 1000 && f.n < 9000, String(f.n)); await still(); assert.deepEqual(await col(), plain.map((v) => v + 0.5)); assert.equal((await fixes('big'))[0].n, 9000);
  const r = await fix('big', { from, to: now, do: 'remove', where: [{ field: 'v', op: '>', value: 100 }] }); await still(); assert.equal((await col()).length, 100); // 0.5 … 99.5
  await undo('big', r.id); await still(); assert.deepEqual(await col(), plain.map((v) => v + 0.5)); await undo('big', f.id); await still(); assert.deepEqual(await col(), plain);
  await fix('big', { from, to: from + HOUR, do: 'empty', field: 'text' }); await fix('big', { from: now - 15 * 24 * HOUR, to: now, do: '+', field: 'v', value: 1 }); await still(); assert.equal((await fixes('big')).length, 4);
  const { id } = (await hub.call('automations', { name: 'old', when: { on: 'time', every: 'day', at: '03:00' }, then: [{ do: 'delete', channel: 'big', days: 17 }] })).data; await hub.call(`automations/${id}/run`, {}); await until(async () => (await fixes('big')).every((x) => x.do !== 'empty')); assert.ok((await fixes('big')).length >= 1); await hub.call(`automations/${id}/remove`, {});
});

test('what goes out has its history with it, and can be put back elsewhere; an Automation reads what is right now', async () => {
  const d = await device('carried'); await post(d.url + '/soil', [{ time: iso(now - 2 * MIN), data: { wet: 900 } }]); const f = await fix('soil', { time: now - 2 * MIN, device: d.id, do: '/', field: 'wet', value: 10 }); assert.equal(f.n, 1);
  await hub.call('automations', { name: 'Dry', when: { on: 'time', every: 'day', at: '03:00' }, read: [{ name: 'now', channel: 'soil', field: 'wet' }], if: { all: [{ field: 'now', op: '<', value: 100 }] }, then: [{ do: 'write', channel: 'said', data: { it: '{now}' } }] }); const a = (await hub.get('automations')).automations.find((x) => x.name === 'Dry'); await hub.call(`automations/${a.id}/run`, {}); assert.deepEqual(await values('said'), [['', '90']]);
  const other = await (await start()).open(); assert.equal((await other.call('import', (await hub.call('export')).data)).status, 200); const l = (await other.get('channels/soil/fixes')).fixes; assert.equal(l.length, 1); await other.call('channels/soil/undo', { id: l[0].id }); assert.match((await other.call('channels/soil/csv?hours=1')).data, /carried,900/); await other.stop();
});

test('a hidden field is nowhere to be seen, and stays: the screen, the CSV, a program, an AI, a card; the Automations that use it are named', async () => {
  const d = await device('h'); await post(d.url + '/mix', { temp: 20, volt: 3.1 }); await hub.call('cards', { channel: 'mix', fields: ['temp', 'volt'] }); const key = await hub.key('look'), ai = await hub.key('ai-look');
  await hub.call('automations', { name: 'Low', when: { on: 'record', channel: 'mix' }, if: { all: [{ field: 'volt', op: '<', value: 3 }] }, then: [{ do: 'write', channel: 'low', data: { volt: '{volt}', at: '{temp}' } }] }); await hub.call('automations', { name: 'Mean', when: { on: 'time', every: 'day' }, then: [{ do: 'sum', channel: 'mix', fields: ['volt'], into: 'mix_daily' }] });
  assert.deepEqual((await hub.get('channels/mix/used')).used, { volt: ['Low', 'Mean'], temp: ['Low'] }); const look = async (path) => JSON.parse((await post(ai, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'look', arguments: { path } } })).data.result.content[0].text), seen = async () => ({ head: (await csv('mix'))[0].slice(2), list: (await get(key + '/channels')).data.channels.find((c) => c.name === 'mix').fields, records: (await get(key + '/channels/mix?hours=1')).data.records.map((r) => Object.keys(r.data)), where: (await get(key + '/channels/mix?hours=1&where=volt>1')).data.records.length, ai: (await look('channels/mix?hours=1')).records.map((r) => Object.keys(r.data)), card: (await hub.get('cards')).cards[0].known.map((f) => f.name) });
  const both = ['temp', 'volt'], all = { head: both, list: both, records: [both], where: 1, ai: [both], card: both }; assert.deepEqual(await seen(), all);
  await hub.call('channels/mix', { fields: { volt: { hidden: true } } }); assert.deepEqual(await seen(), { head: ['temp'], list: ['temp'], records: [['temp']], where: 0, ai: [['temp']], card: ['temp'] });
  await post(d.url + '/mix', { temp: 21, volt: 2.9 }); assert.deepEqual(await values('low'), [['h', '2.9', '21']]); // it goes on working
  assert.match((await hub.call('export')).data, /volt\\":2.9|"volt":2.9|volt/); await hub.call('channels/mix', { fields: { volt: { hidden: false } } }); assert.deepEqual((await values('mix')).map((r) => r[2]), ['3.1', '2.9']);
});

test('who did it is written down; who may only look may not', async () => {
  const me = passkey(), kens = passkey(), make = async (b, key, more) => b.call('passkey/finish', { ...more, ...key.create((await b.call('passkey/start', more)).data, hub.origin) }); await post(hub.shared + '/w', { a: 1 }); await make(hub, me, { name: 'Mika' });
  const r = await fix('w', { from: now - HOUR, to: now + HOUR, do: '+', field: 'a', value: 1 }); await undo('w', r.id); const [f] = await fixes('w'); assert.deepEqual([f.who, f.undoneBy], ['Mika', 'Mika']); assert.ok((await hub.get('settings')).log.some((l) => l.what === 'values corrected' && l.who === 'Mika'));
  const { code } = (await hub.call('people', { name: 'Ken', role: 'viewer' })).data, ken = hub.browser(); await make(ken, kens, { code }); for (const p of ['fix', 'undo']) assert.equal((await ken.call(`channels/w/${p}`, { id: 1 })).status, 403); assert.equal((await ken.call('channels/w/fixes')).status, 403);
});
