// One measurement as one log: begun, added to and ended over HTTP and over the line of a device.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { post, sleep, start, stopAll, until } from './local.mjs';
let hub; before(async () => { hub = await (await start()).open(); }); after(stopAll);
const data = async (id, from = 0) => new Uint8Array(await (await fetch(`${hub.console}api/log/${id}/data?from=${from}`)).arrayBuffer()), text = async (id, from) => new TextDecoder().decode(await data(id, from));
const raw = async (url, body, type) => { const r = await fetch(url, { method: 'POST', body, headers: { 'Content-Type': type } }); return { status: r.status, data: await r.json() }; };
const line = async (url) => { const ws = new WebSocket(url.replace(/^http/, 'ws')), got = []; ws.onmessage = (e) => got.push(JSON.parse(e.data)); await until(() => got.length); let n = 0; return { ws, got, ask: async (x) => { const k = ++n; ws.send(JSON.stringify({ n: k, ...x })); return until(() => got.find((m) => m.n === k)); } }; };
const device = async (id) => (await post(hub.connect, { id })).data.url;

test('over HTTP: whatever comes is added, a piece that comes twice is kept once, and the end is said', async () => {
  const url = await device('oven'), a = await post(`${url}/logs/test`, { title: 'Roast 12', unit: 's', fields: [{ name: 'temp', unit: '°C' }, 'fan'], data: '0,21.5,0' }); assert.equal(a.status, 200);
  const id = a.data.log; assert.match(id, /^l\d+$/); assert.equal(a.data.bytes, 9);
  for (const n of [1, 2, 2]) assert.equal((await raw(`${url}/logs/test/${id}?n=${n}`, `${n},${n * 30},1\n`, 'text/csv')).status, 200);
  assert.equal(await text(id), '0,21.5,0\n1,30,1\n2,60,1\n'); assert.equal(await text(id, 9), '1,30,1\n2,60,1\n');
  let l = await hub.get(`log/${id}`); assert.deepEqual([l.title, l.unit, l.name, l.rows, l.upto, l.going, l.over, l.fields], ['Roast 12', 's', 'oven', 3, 2, true, false, [{ name: 'temp', unit: '°C' }, { name: 'fan' }]]);
  assert.equal((await post(`${url}/logs/test/${id}`, { data: '3,,1', note: 'success', end: true })).status, 200); // a value that is missing stays empty
  l = await hub.get(`log/${id}`); assert.deepEqual([l.note, l.going, l.over, l.rows, l.upto], ['success', false, true, 4, 3]);
  assert.equal((await post(`${url}/logs/test/${id}`, { data: '4,1,1' })).status, 409); assert.equal((await post(`${url}/logs/test/${id}`, { note: 'failure' })).status, 200);
  await hub.call(`log/${id}`, { note: 'burnt', title: 'Roast 12b' }); l = await hub.get(`log/${id}`); assert.deepEqual([l.note, l.title], ['burnt', 'Roast 12b']);
});
test('a whole log in one request, with the URL that only sends; and no channel is made', async () => {
  const r = await post(`${hub.shared}/logs/test`, { fields: ['v'], data: '0,1\n5,2\n', note: 'ok', end: true }); assert.equal(r.status, 200);
  const l = await hub.get(`log/${r.data.log}`); assert.deepEqual([l.device, l.unit, l.over, l.bytes, l.rows, l.note], [null, null, true, 8, 2, 'ok']); assert.equal((await hub.get('channels')).channels.length, 0);
});
test('what cannot be read is refused, and says why', async () => {
  const url = await device('oven'), other = await device('other'), id = (await post(`${url}/logs/test`, { fields: ['a', 'b'] })).data.log;
  for (const [d, why] of [['1,2', /index \(a number\) and 2 values/], ['x,1,2', /index/], ['2027-01-02,1,2', /index/], [',1,2', /index/], ['1,2,abc', /abc/]]) { const r = await post(`${url}/logs/test/${id}`, { data: d }); assert.equal(r.status, 400); assert.match(r.data.error, why); }
  assert.equal((await post(`${url}/logs/test`, {})).status, 400); assert.equal((await post(`${url}/logs/test`, { fields: ['a'], form: 'x' })).status, 400); assert.equal((await post(`${other}/logs/test/${id}`, { data: '1,2,3' })).status, 404); assert.equal((await post(`${url}/logs/test/l999`, { data: '1,2,3' })).status, 404);
});
test('over the line: begun, added to, and over when the line is cut', async () => {
  const url = await device('robot'), w = await line(url), a = await w.ask({ log: { category: 'jump', title: 'Jump', unit: 'us', fields: ['ax', 'ay'], data: '0,1,2' } }); assert.equal(a.status, 200);
  const b = await w.ask({ log: a.log, data: '100,3,4\n200,5,6\n' }); assert.deepEqual([b.status, b.bytes], [200, 22]); assert.equal((await hub.get(`log/${a.log}`)).going, true);
  assert.equal((await post(`${url}/logs/jump/${a.log}`, { data: '300,1,1' })).status, 409); // it belongs to the line
  w.ws.close(); await until(async () => (await hub.get(`log/${a.log}`)).over);
  const v = await line(url); assert.equal((await v.ask({ log: a.log, data: '300,1,1' })).status, 409); assert.equal(await text(a.log), '0,1,2\n100,3,4\n200,5,6\n');
  const c = await v.ask({ log: { category: 'jump', fields: ['ax'] } }); await v.ask({ log: c.log, data: '0,1' }); await v.ask({ log: c.log, end: true, note: 'done' }); const l = await hub.get(`log/${c.log}`); assert.deepEqual([l.over, l.note], [true, 'done']); v.ws.close();
});
test('numbers as they are in memory, over the line and over HTTP', async () => {
  const url = await device('imu'), w = await line(url), { log } = await w.ask({ log: { category: 'imu', unit: 'us', form: 'i16', fields: [{ name: 'ax', unit: 'g', scale: 0.001 }, { name: 'ay' }] } });
  const rows = (from, n) => { const b = Buffer.alloc(n * 8); for (let i = 0; i < n; i++) { b.writeUInt32LE((from + i) * 1000, i * 8); b.writeInt16LE(-from - i, i * 8 + 4); b.writeInt16LE(0, i * 8 + 6); } return b; };
  w.ws.send(rows(0, 50)); w.ws.send(rows(50, 50)); await until(() => w.got.some((m) => m.log === log && m.bytes === 800));
  assert.deepEqual(Buffer.from(await data(log)), rows(0, 100)); { const l = await hub.get(`log/${log}`); assert.deepEqual([l.upto, l.rows], [99_000, 100]); }
  w.ws.send(Buffer.alloc(7)); await until(() => w.got.some((m) => /8 bytes/.test(m.error))); w.ws.close();
  const h = (await post(`${url}/logs/test`, { form: 'f32', fields: ['v'] })).data.log, f = Buffer.alloc(8); f.writeFloatLE(1.5, 4); assert.equal((await raw(`${url}/logs/test/${h}`, f, 'application/octet-stream')).data.bytes, 8);
});
test('as long as it gets: over many rows, and read back as it was', async () => {
  const url = await device('big'), { log } = (await post(`${url}/logs/test`, { fields: ['a'], form: 'i16' })).data, part = (k) => { const b = Buffer.alloc(300_000); for (let i = 0; i < 50_000; i++) { b.writeUInt32LE(k * 50_000 + i, i * 6); b.writeInt16LE((i * 7 + k) % 30_000, i * 6 + 4); } return b; };
  const all = []; for (let k = 0; k < 40; k++) { all.push(part(k)); assert.equal((await raw(`${url}/logs/test/${log}?n=${k}`, all[k], 'application/octet-stream')).status, 200); } // 12 MB
  const whole = Buffer.concat(all); assert.ok(whole.equals(Buffer.from(await data(log)))); assert.equal((await hub.get(`log/${log}`)).rows, 2_000_000); for (const from of [4_000_000, 899_999, 900_000, 11_999_999]) assert.ok(whole.subarray(from).equals(Buffer.from(await data(log, from))), `from ${from}`);
  const long = Array.from({ length: 200_000 }, (_, i) => `${i},${i % 97}.5\n`).join(''), one = await post(`${url}/logs/test`, { fields: ['a'], data: long, end: true }); assert.equal(one.status, 200); assert.equal(await text(one.data.log), long);
  const two = (await post(`${url}/logs/test`, { fields: ['a'] })).data.log; assert.equal((await raw(`${url}/logs/test/${two}`, long.trimEnd(), 'text/csv')).status, 200); await raw(`${url}/logs/test/${two}`, '200000,1', 'text/csv'); assert.equal(await text(two), long + '200000,1\n'); // the last line may come without its end
  const bad = await raw(`${url}/logs/test/${two}`, long + 'x,1\n', 'text/csv'); assert.equal(bad.status, 400); { const l = await hub.get(`log/${two}`); assert.deepEqual([l.upto, l.rows], [200_000, 200_001]); }
  await hub.call(`log/${log}/remove`, {}); assert.equal((await hub.call(`log/${log}`)).status, 404); await sleep(0);
});
test('an index is any number, and the rows stay in the order in which they came', async () => {
  const url = await device('angle'), said = '-10.5,1\n30,2\n30,3\n0.25,4\n1798000000000,5\n2,6\n', { log } = (await post(`${url}/logs/test`, { unit: 'times round', fields: ['v'], data: said })).data, l = await hub.get(`log/${log}`);
  assert.equal(await text(log), said); assert.deepEqual([l.unit, l.rows, l.upto], ['times round', 6, 2]);
});
test('categories are there by themselves, hold only their own logs, and go with the last of them', async () => {
  const url = await device('oven'), a = (await post(`${url}/logs/${encodeURIComponent('焙煎 A')}`, { title: 'one', fields: ['v'], data: '0,1' })).data.log, b = (await post(`${url}/logs/kiln`, { fields: ['v'] })).data.log;
  const names = async () => (await hub.get('logs')).categories.map((c) => c.name); assert.ok((await names()).includes('焙煎 A')); assert.deepEqual((await hub.get('logs')).categories.find((c) => c.name === 'kiln').logs, 1);
  assert.deepEqual((await hub.get(`logs/${encodeURIComponent('焙煎 A')}`)).logs.map((l) => [l.id, l.title, l.category]), [[a, 'one', '焙煎 A']]); assert.equal((await post(`${url}/logs/kiln/${a}`, { data: '1,2' })).status, 404); // the id belongs to another one
  assert.equal((await post(`${url}/logs/`, { fields: ['v'] })).status, 400); assert.equal((await post(`${url}/logs/a/b/c`, {})).status, 404);
  const w = await line(url), r = await w.ask({ log: { fields: ['v'] } }); assert.equal(r.status, 400); assert.match(r.error, /category/); w.ws.close(); await hub.call(`log/${b}/remove`, {}); assert.ok(!(await names()).includes('kiln'));
});
const make = async (x) => { const r = await hub.call('automations', x); assert.equal(r.status, 200, JSON.stringify(r.data)); return r.data.id; }, runs = async (id) => (await hub.get(`automations/${id}/runs`)).runs, texts = async (from) => (await hub.get('notices')).notices.map((n) => n.text).filter((x) => x.startsWith(from + ' ')).reverse();
const tell = (name, when, more) => make({ name, when: { on: 'log', ...when }, then: [{ do: 'notify', text: `${name} {title}: {how}, {result}, {note}, {rows}, {lastIndex}, {device}` }], ...more });
test('an Automation begins when a log has ended: the device says so, or its line is cut; what it sees of the log', async () => {
  const url = await device('a1'), any = await tell('any', {}), bad = await tell('bad', { category: 'kiln' }, { if: { all: [{ field: 'result', op: '!=', value: 'ok' }] } }), begin = async (c, x = {}) => (await post(`${url}/logs/${c}`, { fields: ['v'], ...x })).data.log;
  const a = await begin('kiln', { title: 'one', data: '0,1\n2.5,1' }); assert.equal((await runs(any)).length, 0); await post(`${url}/logs/kiln/${a}`, { end: true, result: 'ok', note: 'fine' }); assert.deepEqual(await texts('any'), ['any one: ended, ok, fine, 2, 2.5, a1']); assert.equal((await hub.get('log/' + a)).result, 'ok');
  await begin('kiln', { title: 'two', data: '0,1', result: 7, end: true }); await begin('other', { title: 'three', data: '0,1', end: true }); assert.deepEqual(await texts('bad'), ['bad two: ended, 7, , 1, 0, a1']); assert.deepEqual((await runs(bad)).map((r) => r.what), ['ran', 'check']);
  const w = await line(url), r = await w.ask({ log: { category: 'kiln', title: 'four', fields: ['v'], data: '0,1' } }); await w.ask({ log: r.log, result: 'half' }); w.ws.close(); await until(async () => (await texts('bad')).length === 2); assert.equal((await texts('bad'))[1], 'bad four: cut, half, , 1, 0, a1');
  await hub.call(`log/${a}`, { result: 'burnt' }); await post(`${url}/logs/kiln/${a}`, { result: 'worse' }); assert.equal((await hub.get('log/' + a)).result, 'worse'); assert.equal((await texts('any')).length, 4); // corrected later: it did not end once more
  for (const when of [{ silent: 0 }, { within: -1 }, { category: 5 }]) assert.equal((await hub.call('automations', { name: 'x', when: { on: 'log', ...when }, then: [{ do: 'notify', text: 'x' }] })).status, 400);
  await hub.call(`automations/${bad}/run`, {}); assert.match((await texts('bad')).at(-1), /^bad four: ended/); for (const id of [any, bad]) await hub.call(`automations/${id}/remove`, {});
});
test('a log that nobody ends: taken as ended when nothing came for a while, or so long after it began; once, and it is still added to', async () => {
  const url = await device('a2'), begin = async (title) => (await post(`${url}/logs/open`, { title, fields: ['v'], data: '0,1' })).data.log, add = (id, x) => post(`${url}/logs/open/${id}`, x);
  const quiet = await tell('quiet', { category: 'open', silent: 0.05 }), late = await tell('late', { category: 'open', within: 0.1 }), both = await tell('both', { category: 'open', silent: 0.05, within: 0.1 }, { if: { all: [{ field: 'rows', op: '>', value: 4 }] } });
  const a = await begin('A'), b = await begin('B'); await add(b, { end: true, result: 'ok' }); for (let i = 1; i < 9; i++) { await sleep(1000); await add(a, { data: `${i},1` }); } // comes every second, for longer than 6 seconds
  assert.deepEqual((await texts('quiet')).filter((x) => / A/.test(x)), []); assert.equal((await texts('late')).filter((x) => /late A: late, , , [67], [56], a2/.test(x)).length, 1); assert.equal((await texts('both')).filter((x) => /A: late/.test(x)).length, 1);
  await until(async () => (await texts('quiet')).some((x) => x === 'quiet A: silent, , , 9, 8, a2')); assert.equal((await hub.get('log/' + a)).over, false); assert.equal((await add(a, { data: '9,1' })).status, 200); await sleep(5000); await add(a, { end: true });
  for (const k of ['quiet', 'late', 'both']) assert.equal((await texts(k)).filter((x) => / A/.test(x)).length, 1, k); assert.deepEqual((await texts('quiet')).filter((x) => / B/.test(x)), ['quiet B: ended, ok, , 1, 0, a2']);
  const c = await begin('C'); await until(async () => (await texts('late')).some((x) => /C: late/.test(x))); assert.equal((await texts('both')).filter((x) => / C/.test(x)).length, 0); await add(c, { data: '1,1\n2,1\n3,1\n4,1' }); await until(async () => (await texts('both')).some((x) => /C: silent, , , 5/.test(x))); // it did not fit at first
  const d = await begin('D'); await hub.call(`log/${d}/remove`, {}); await sleep(7000); assert.equal((await texts('quiet')).filter((x) => / D/.test(x)).length, 0); for (const id of [quiet, late, both]) await hub.call(`automations/${id}/remove`, {});
});
test('a program and an AI look at the logs: the list, a part of the data, all of it as a CSV', async () => {
  const url = await device('p1'), key = await hub.key(), ask = async (path) => { const r = await fetch(`${key}/${path}`), t = await r.text(); return { status: r.status, x: r.headers.get('content-type').startsWith('text/csv') ? t : JSON.parse(t) }; }, begin = async (x) => (await post(`${url}/logs/${encodeURIComponent('試験 1')}`, x)).data.log, c = encodeURIComponent('試験 1');
  const a = await begin({ title: 'small', unit: 'mm', result: 'ok', fields: [{ name: 'f', unit: 'N' }, 'g'], data: '2,20.123456789,\n1,10,5\n3,30,7', end: true }), b = await begin({ title: 'large', unit: 'us', form: 'i16', fields: [{ name: 'ax', unit: 'g', scale: 0.001 }, 'ay'] }), N = 200_000;
  const d = Buffer.alloc(N * 8); for (let i = 0; i < N; i++) { d.writeUInt32LE(i * 10, i * 8); d.writeInt16LE(i % 1000, i * 8 + 4); d.writeInt16LE(i === 123_456 ? 9999 : 1, i * 8 + 6); } await raw(`${url}/logs/${c}/${b}`, d, 'application/octet-stream');
  assert.ok((await ask('logs')).x.categories.some((x) => x.name === '試験 1' && x.logs === 2)); const l = (await ask(`logs/${c}`)).x; assert.equal(l.next, null); assert.deepEqual(l.logs.map((x) => [x.title, x.result, x.name, x.rows, x.lastIndex, x.ended, x.unit]), [['large', null, 'p1', N, 1_999_990, false, 'us'], ['small', 'ok', 'p1', 3, 3, true, 'mm']]); assert.deepEqual(l.logs[1].fields, [{ name: 'f', unit: 'N' }, { name: 'g' }]);
  for (const [q, n] of [['where=result!=ok', 1], ['where=result=ok&hours=1', 1], ['where=rows>1000&device=p1', 1], ['to=2026-01-01', 0], ['where=title=none', 0]]) assert.equal((await ask(`logs/${c}?${q}`)).x.logs.length, n, q);
  assert.equal((await ask(`logs/${c}/${a}`)).x.title, 'small'); const s = (await ask(`logs/${c}/${a}/data`)).x; assert.deepEqual([s.count, s.step, s.columns, s.rows, s.from, s.to], [3, null, ['index', 'f', 'g'], [[1, 10, 5], [2, 20.12346, null], [3, 30, 7]], 1, 3]); assert.deepEqual(s.fields, [{ name: 'f', unit: 'N', min: 10, max: 30, avg: 20.04115 }, { name: 'g', min: 5, max: 7, avg: 6 }]);
  const w = (await ask(`logs/${c}/${b}/data`)).x; assert.equal(w.rows.length, 100); assert.deepEqual(w.columns, ['index', 'ax.min', 'ax.max', 'ax.avg', 'ay.min', 'ay.max', 'ay.avg']); assert.deepEqual([w.count, w.from, w.to, w.fields[0].min, w.fields[0].max, w.fields[1].max], [N, 0, 1_999_990, 0, 0.999, 9999]); const peak = w.rows.find((r) => r[5] === 9999); assert.ok(peak[0] <= 1_234_560 && peak[0] + w.step > 1_234_560); // nothing that stands out is lost
  const near = (await ask(`logs/${c}/${b}/data?from=1234550&to=1234570&field=ay`)).x; assert.deepEqual([near.columns, near.rows], [['index', 'ay'], [[1234550, 1], [1234560, 9999], [1234570, 1]]]); assert.equal((await ask(`logs/${c}/${b}/data?points=7`)).x.rows.length, 7); assert.equal((await ask(`logs/${c}/${b}/data?from=5000000`)).x.count, 0);
  assert.equal((await ask(`logs/${c}/${a}/csv`)).x, 'index (mm),f (N),g\r\n2,20.123456789,\n1,10,5\n3,30,7\n'); const all = (await ask(`logs/${c}/${b}/csv`)).x.split('\r\n'); assert.deepEqual([all.length, all[0], all[1], all[123_457], all.at(-2)], [N + 2, 'index (us),ax (g),ay', '0,0,1', '1234560,0.456,9999', '1999990,0.999,1']);
  for (const [p, status] of [[`logs/kiln/${a}`, 404], [`logs/${c}/l9999`, 404], [`logs/${c}/${a}/data?points=0`, 400], [`logs/${c}/${a}/data?field=x`, 400], [`logs/${c}/${a}/data?from=x`, 400], [`logs/${c}/${a}/other`, 404]]) assert.equal((await ask(p)).status, status, p); assert.equal((await post(`${key}/logs/${c}`, { fields: ['v'] })).status, 404); // it only looks
  const ai = await hub.key('ai-look', 'Claude'), look = async (path) => { const r = (await post(ai, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'look', arguments: { path } } })).data.result; return r.isError ? r.content[0].text : JSON.parse(r.content[0].text); };
  assert.equal((await look('logs/試験 1?where=result=ok')).logs[0].id, a); assert.equal((await look(`logs/試験 1/${b}/data`)).rows.length, 100); assert.match(await look(`logs/試験 1/${b}/csv`), /for programs/); assert.match(await look(`logs/試験 1/${b}/data?points=10000`), /fewer points/);
  for (let i = 0; i < 120; i++) await post(`${url}/logs/many`, { title: `${i}`, fields: ['v'], data: '0,1', end: true }); const first = (await ask('logs/many')).x, second = await (await fetch(first.next)).json(); assert.deepEqual([first.logs.length, second.logs.length, second.logs.at(-1).title, second.next], [100, 20, '0', null]); assert.match((await look('logs/many')).next, /^logs\/many\?before=\d+$/);
});
