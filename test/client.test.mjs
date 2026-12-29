// The JavaScript library against the product on this machine, by both roads.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, before, test } from 'node:test';
import { Device, join } from '../clients/js/device.js';
import { Listener } from '../clients/js/listen.js';
import { install, sleep, stopAll, until } from './local.mjs';

let a;
const at = 'namespaces/main', get = async (path) => (await a.call(`${at}/${path}`)).data, put = async (path, body = {}) => { const r = await a.call(`${at}/${path}`, body); assert.equal(r.status, 200, JSON.stringify(r.data)); return r.data; };
const values = async (id, name = 'temp') => (await get(`datasets/${(await get(`devices/${id}`)).dataset}/points?name=${name}`)).points.map((p) => p[1]);
before(async () => { a = await install(8891); await a.owner(); });
after(stopAll);

for (const [road, base] of [['connected', () => a.ws], ['visits', () => a.base]]) {
  test(`${road}: State, values, what it should be like, a Command carried out once, the pace`, async () => {
    const made = await put('devices', { name: road });
    await put('desired', { to: made.id, set: { every: 1, led: 'on' } });
    const first = await put('commands', { to: made.id, name: 'open', args: { sec: 2 } }), ran = [], wanted = []; let n = 0;
    const device = new Device(`${base()}/${made.key}`).onDesired((w) => wanted.push(w)).onCommand('open', (args) => { ran.push(args); return 'opened'; }).onMeasure(() => (n < 3 ? { temp: 20 + n++ } : null)).state({ fw: '2', x: 1 }).event('boot', { why: 'power' });
    device.start(); await sleep(1300);
    device.state({ x: null, y: 2 }); const second = await put('commands', { to: made.id, name: 'nothing-like-it' });
    assert.ok(await until(async () => (await get(`devices/${made.id}`)).commands.every((c) => c.done) && n === 3 && (await get(`devices/${made.id}`)).state.y === 2)); await sleep(300); device.stop();
    const v = await get(`devices/${made.id}`), done = Object.fromEntries(v.commands.map((c) => [c.id, c.result]));
    assert.deepEqual([device.every, wanted[0], ran, v.state], [1, { led: 'on' }, [{ sec: 2 }], { fw: '2', y: 2 }]);
    assert.deepEqual([done[first.id], done[second.id]], ['"opened"', '"no such command"']); assert.deepEqual(v.events.filter((e) => e.type === 'boot').map((e) => e.data), [{ why: 'power' }]);
    assert.deepEqual(await values(made.id), [20, 21, 22]);
  });
}
test('the line drops without a word, again and again: every value is there once, and no Event is lost', async (t) => {
  const made = await put('devices', { name: 'cut' }), log = [], lines = []; let n = 0;
  class Line extends WebSocket { constructor(x) { super(x); lines.push(this); } }
  await put('desired', { to: made.id, set: { every: 1 } });
  const device = new Device(`${a.ws}/${made.key}`, { WebSocket: Line, log: (...x) => log.push(x.join(' ')) }).start();
  t.after(() => device.stop()); // also when it fails: one that goes on for ever would keep the whole run waiting
  for (let i = 0; i < 60; i++) { device.measured({ temp: ++n }); if (i % 10 === 5) device.event('tick', { i }); device.flush(); if (i % 15 === 14) lines.at(-1).close(); await sleep(60); }
  const all = Array.from({ length: 60 }, (_, i) => i + 1);
  assert.ok(await until(async () => (await values(made.id)).length >= 60, 25), log.join(' | '));
  // Every value once. Not their order: values 0.06 s apart fall into the same second, and a second is the time kept with a value: one sent again after a drop may be stored after its neighbours.
  assert.deepEqual((await values(made.id)).sort((x, y) => x - y), all);
  assert.deepEqual((await get(`devices/${made.id}`)).events.filter((e) => e.type === 'tick').map((e) => e.data.i).reverse(), [5, 15, 25, 35, 45, 55]);
  assert.ok(await until(() => log.at(-1) === 'connected')); // the last drop may still be going on: then it would be refused, and not cut off
  const { key } = await put(`devices/${made.id}/key`); assert.ok(await until(() => log.some((l) => l.startsWith('line dropped 4001'))), log.join(' | ')); assert.ok(key);
});
test('another line comes with the same key: the one that was cut stays away, and does not cut the other off in turn', async (t) => {
  const made = await put('devices', { name: 'twin' }), first = [], second = [];
  const one = new Device(`${a.ws}/${made.key}`, { log: (...x) => first.push(x.join(' ')) }).start(); t.after(() => one.stop());
  assert.ok(await until(() => first.includes('connected')));
  const two = new Device(`${a.ws}/${made.key}`, { log: (...x) => second.push(x.join(' ')) }).start(); t.after(() => two.stop());
  assert.ok(await until(() => first.some((l) => l.startsWith('line dropped 4000'))), first.join(' | ')); assert.ok(first.includes('another line came with this key'));
  const away = Number(/back in (\d+) s/.exec(first.find((l) => l.startsWith('line dropped 4000')))[1]); assert.ok(away >= 30 && away <= 90, String(away));
  await sleep(3000); assert.ok(!second.some((l) => l.startsWith('line dropped')), second.join(' | '));
});
test('a device that makes itself what was asked for says so at once, by either road; the same asked again hurries nothing', async () => {
  const one = await put('devices', { name: 'follows' }), two = await put('devices', { name: 'follows too' }), led = async (d) => (await get(`devices/${d.id}`)).state?.led;
  const follow = (d) => d.onDesired((w) => d.state({ led: w.led ?? 'off' })).state({ led: 'off' }).start();
  const c = follow(new Device(`${a.ws}/${one.key}`)); assert.ok(await until(async () => (await led(one)) === 'off'));
  await put('desired', { to: one.id, set: { led: 'on' } }); assert.ok(await until(async () => (await led(one)) === 'on', 10), 'long before its pace of a minute'); c.stop();
  let n = 0; const v = follow(new Device(`${a.base}/${two.key}`, { fetch: (...x) => { n++; return fetch(...x); } })); assert.ok(await until(async () => (await led(two)) === 'off'));
  await put('desired', { to: two.id, set: { led: 'on' } }); const before = n; v.flush();
  assert.ok(await until(async () => (await led(two)) === 'on', 10)); await sleep(500); assert.equal(n - before, 2, 'the visit that hears it, and one more to say so');
  const then = n; v.flush(); await sleep(1500); assert.equal(n - then, 1, 'heard again, it is the same: one visit, as ever'); v.stop();
});
test('Cloudflare answers before the hub (the free requests are used up, or the client is not let in): the device stays away for an hour, and says what it is', async () => {
  // Never seen for real: the requests of a day are used up only on purpose. The answers here are what Cloudflare's pages describe.
  const front = (status, body, seen = []) => Object.assign(async (url, init) => { seen.push(init?.headers?.['User-Agent']); return new Response(body, { status }); }, { seen });
  const once = async (address, fetch, more = {}) => { const log = []; const d = new Device(address, { fetch, log: (...x) => log.push(x.join(' ')), ...more }).start(); await until(() => log.some((l) => /back in/.test(l)) && (!more.WebSocket || log.some((l) => /Cloudflare/.test(l))), 15); d.stop(); return log; };
  const used = front(429, 'error code: 1027'), a1 = await once('https://nowhere.example/key', used);
  assert.match(a1.join('\n'), /the free requests of the day are used up \(Cloudflare 1027\) 429 back in 3600 s/); assert.equal(used.seen[0], 'HubShip-js/0.0.0');
  assert.match((await once('https://nowhere.example/key', front(403, 'error code: 1010'))).join('\n'), /Cloudflare did not let this client in \(1010\) 403 back in 3600 s/);
  assert.match((await once('https://nowhere.example/key', front(429, JSON.stringify({ error: 'slow down', retry: 90 })))).join('\n'), /refused 429 back in 90 s/, 'the hub\'s own: as long as it says');
  // A line that does not open says nothing of why: after three in a row, the device asks once in plain HTTP.
  class Shut { constructor() { setTimeout(() => this.onclose?.({ code: 1006 }), 0); } close() {} send() {} }
  const asked = front(429, 'error code: 1027'), line = await once('wss://nowhere.example/key', asked, { WebSocket: Shut }), last = Number(/back in (\d+) s/.exec(line.at(-1))[1]);
  assert.equal(asked.seen.length, 1, 'asked once, at the third'); assert.ok(last >= 3600 && last <= 4320, `the line is left alone for an hour: ${line.at(-1)}`);
});
test('a relay speaks for those behind it, and they are told what they should do', async () => {
  const relay = await put('devices', { name: 'relay' }), c1 = await put('devices', { name: 'c1', via: relay.id }); await put('desired', { to: 'all', set: { every: 1 } });
  const device = new Device(`${a.base}/${relay.key}`), child = device.behind('c1').state({ led: 'off' }).onDesired((w) => w.led && child.state({ led: w.led })).onCommand('ring', () => 'rang').measured({ rain: 3 });
  device.start(); await put('desired', { to: c1.id, set: { led: 'on' } }); const c = await put('commands', { to: c1.id, name: 'ring' });
  assert.ok(await until(async () => (await get(`devices/${c1.id}`)).state?.led === 'on' && (await get(`commands/${c.id}`)).devices[0].result === 'rang'), JSON.stringify(await get(`devices/${c1.id}`))); device.stop();
  assert.deepEqual(await values(c1.id, 'rain'), [3]);
  const real = Date.now, late = new Device(`${a.base}/${relay.key}`); let rung = 0; late.behind('c1').onCommand('ring', () => { rung++; }); await put('commands', { to: c1.id, name: 'ring', ttl: 60 });
  try { Date.now = () => real() + 86400_000; late.start(); assert.ok(await until(() => rung)); } finally { Date.now = real; late.stop(); } // the relay's clock is a day ahead: no Command is too late for that
});
test('a file it should have is fetched, by either road, and by one behind a relay; then it says that it has it', async () => {
  const bytes = randomBytes(300_000), up = await a.call(`${at}/files?name=${encodeURIComponent('冬.png')}`, bytes, { raw: true }), got = {}, log = []; assert.equal(up.status, 200, JSON.stringify(up.data)); assert.equal(up.data.size, 300_000);
  const one = await put('devices', { name: 'one', tags: ['wall'] }), two = await put('devices', { name: 'two', tags: ['wall'] }), c = await put('devices', { name: 'c', tags: ['wall'], via: two.id }); await put('desired', { to: ['wall'], set: { every: 1, image: up.data.id, sound: up.data.id, other: 'x' } });
  const first = new Device(`${a.ws}/${one.key}`, { log: (...x) => log.push(x.join(' ')) }).onFile('image', async (b, id) => { await sleep(100); got.one = [id, Buffer.from(b)]; }).onFile('other', () => { got.other = true; }).onFile('sound', () => { throw new Error('no room'); });
  const second = new Device(`${a.base}/${two.key}`).onFile('image', (b) => { got.two = b.length; }); second.behind('c').onFile('image', () => {});
  first.start(); second.start(); assert.ok(await until(async () => (await Promise.all([one, two, c].map((d) => get(`devices/${d.id}`)))).every((d) => d.state?.image === up.data.id)), log.join(' | ')); first.stop(); second.stop();
  assert.equal(got.one[0], up.data.id); assert.ok(got.one[1].equals(bytes)); assert.deepEqual([got.two, got.other], [300_000, undefined]);
  assert.equal((await get(`devices/${one.id}`)).state.sound, undefined, 'what went wrong is not said to be there'); assert.ok(log.some((l) => /sound.*no room/.test(l)));
  const { status, headers } = await a.call(`${at}/files/${up.data.id}`); assert.deepEqual([status, headers.get('Content-Disposition')], [200, `attachment; filename*=UTF-8''${encodeURIComponent('冬.png')}`]);
  assert.equal((await a.call(`${at}/files?name=big`, Buffer.alloc(4_000_001), { raw: true })).status, 413);
});
test('many join with one program, and a screen gets what it is to show', async () => {
  const j = await put('joining', { many: 2, hours: 1, tags: ['screen'] }), one = await join(`${a.ws}/${j.key}`, { chip: 'aa:1', name: 'wall' }); assert.ok(one.key); assert.equal(await join(`${a.base}/${j.key.slice(0, -2)}xx`, { chip: 'x' }), null);
  const shop = await put('devices', { name: 'shop 1', tags: ['counter'] }); await put('boards', { name: 'guests', of: ['counter'], point: 'guests', gap: 1, to: ['screen'] });
  let shown = null; const wall = new Device(`${a.ws}/${one.key}`).onShow((b) => { shown = structuredClone(b); }).start(); new Device(`${a.base}/${shop.key}`).measured({ guests: 12 }).start().stop();
  assert.ok(await until(() => shown?.guests?.[0]?.[1] === 12), JSON.stringify(shown)); assert.deepEqual(shown, { guests: [['shop 1', 12]] }); wall.stop();
});

test('a program that listens: everything first, then what changes; a line that is dead without a word is noticed; it ends with its key', async (t) => {
  const d = await put('devices', { name: 'heard' }), app = await put('apps', { name: 'wall' }), all = [], got = [], ends = [], log = [], lines = []; let deaf = false, slow = 0;
  class Line extends WebSocket { constructor(x) { super(x); lines.push(this); } send(x) { if (!deaf) super.send(x); } }
  const post = (m) => fetch(`${a.base}/${d.key}`, { method: 'POST', body: JSON.stringify(m) }), last = () => got.filter((m) => m.device === d.id && m.name === 'temp').map((m) => m.v);
  const listener = new Listener(`${a.ws}/${app.key}`, { WebSocket: Line, ping: 0.5, patience: 1.5, log: (...x) => log.push(x.join(' ')), fetch: async (...x) => { const r = await fetch(...x); await sleep(slow); return r; } });
  t.after(() => listener.stop()); listener.onAll((devices) => { all.push(devices); got.push('all'); }).onChange((m) => { got.push(m); if (m.v === 2) throw new Error('mine'); }).onEnd((why) => ends.push(why));
  slow = 700; listener.start(); await until(() => lines.length && lines[0].readyState === 1); await sleep(200); await post({ now: { temp: 1 } });
  assert.ok(await until(() => last().length === 1)); assert.equal(got[0], 'all', 'what came while everything was read is told after it'); assert.ok(all[0].some((x) => x.id === d.id)); slow = 0;
  await post({ now: { temp: 2 }, state: { on: true } }); await post({ now: { temp: 3 } }); assert.ok(await until(() => last().length === 3)); assert.deepEqual(last(), [1, 2, 3]); assert.ok(got.some((m) => m.state?.on === true)); assert.ok(log.some((l) => l.includes('mine')), 'a mistake in the program is told, and the line stays'); assert.equal(lines.length, 1);
  await sleep(2500); assert.equal(lines.length, 1, 'quiet, and still the same line'); deaf = true; assert.ok(await until(() => lines.length === 2, 15), 'nobody answers: another line'); deaf = false;
  assert.ok(await until(() => all.length >= 2, 30), 'and everything is read again'); await post({ now: { temp: 4 } }); assert.ok(await until(() => last().at(-1) === 4, 20));
  await put(`apps/${app.id}/key`); assert.ok(await until(() => ends.length === 1)); assert.deepEqual(ends, ['key']); const n = lines.length; await sleep(2500); assert.equal(lines.length, n, 'it does not come back');
  const late = new Listener(`${a.ws}/${app.key}`).onEnd((why) => ends.push(why)).start(); t.after(() => late.stop()); assert.ok(await until(() => ends.length === 2), 'the key was changed while no line was open');
});
