// The place, use by use, with the settings a person would write ("for": "15m", "at": "07:00"): the clock is moved on
// instead of waited for. Between almost every two steps the Object is pushed out of memory (its connections stay), so
// that nothing may rest on memory. Every scene has a place of its own, and they run side by side.
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { after, describe, it } from 'node:test';
import { base, inside, isSet, mf, open, OWNER, post, sleep, until } from './place-stage.mjs';

after(() => mf.dispose());

describe('a place', { concurrency: 8 }, () => {
  it('home: a button lights all lamps; one added later is lit too; it outlives the sleep', async () => {
    const p = await open(), button = await p.joined('button'), lamp = await p.joined('lamp 1', ['light']);
    const f = await p.flow({ name: 'lights', when: { of: button.id, event: 'press' }, steps: [{ desired: { to: ['light'], set: { power: 'on' } } }] });
    await p.nap();
    await button.say({ events: [{ type: 'press', id: 1 }] });
    assert.ok(await isSet(lamp, 'power', 'on'));
    await p.nap();
    const late = await p.joined('lamp 2', ['light']);
    assert.ok(await isSet(late, 'power', 'on'));
    await button.say({ events: [{ type: 'press', id: 1 }] }); // the same press, sent again
    const runs = await p.trace(f);
    assert.equal(runs.length, 1); assert.deepEqual(runs[0].trace, ['steps.1 desired: set: 1 device(s), 1 connected']); assert.equal(runs[0].status, 'complete');
  });
  it('home: at seven on weekdays the remote control says "heater on": no value anywhere', async () => {
    const p = await open(), remote = await p.joined('remote', [], { silence: 86400 * 30 });
    await p.at('23:00');
    const f = await p.flow({ name: 'morning', when: { at: '07:00', days: ['mon', 'tue', 'wed', 'thu', 'fri'] }, steps: [{ command: { to: remote.id, name: 'ir', args: { send: 'heater on' }, ttl: 600 } }] });
    await p.skip(7 * 24 * 60);
    assert.ok(await until(() => remote.commands.length === 5), String(remote.commands.length));
    assert.deepEqual([...new Set(remote.commands.map((c) => new Date((c.expires - 600 + 9 * 3600) * 1000).toISOString().slice(11, 16)))], ['07:00']);
    assert.equal((await p.trace(f)).length, 5);
  });
  it('home: a window left open for ten minutes is told once, and closed too; a short airing is not told', async () => {
    const p = await open(), w = await p.joined('window');
    await p.flow({ name: 'window', when: { of: w.id, state: 'window', is: 'open', for: '10m' }, steps: [{ notify: { text: '{{device}} is still open' } }], after: [{ notify: { text: '{{device}} is closed' } }] });
    await w.say({ state: { window: 'open' } }); await p.pass(9, [w]); await w.say({ state: { window: 'closed' } }); await p.pass(20, [w]);
    assert.deepEqual(await p.told(), []);
    await w.say({ state: { window: 'open' } }); await p.pass(30, [w]);
    assert.deepEqual(await p.told(), ['window is still open']);
    await w.say({ state: { window: 'closed' } });
    assert.ok(await until(async () => (await p.told()).length === 2)); assert.equal((await p.told())[1], 'window is closed');
    assert.ok((await inside('home', 'what', p.ns)).some((m) => m.text === 'window is still open' && m.title === 'window'), 'it went to the phones');
  });
  it('home: what a hand has just set is left alone, and an hour later it is not', async () => {
    const p = await open(), lamp = await p.joined('lamp', ['light']), other = await p.joined('hall', ['light']);
    const f = await p.flow({ name: 'off', when: { hook: true }, steps: [{ desired: { to: ['light'], set: { power: 'off' } } }] }), { key } = await p.put(`flows/${f}/key`);
    await p.put('desired', { to: lamp.id, set: { power: 'on' } }); await p.pass(10, [lamp, other]);
    await post(key, {});
    assert.ok(await isSet(other, 'power', 'off')); assert.equal(lamp.desired.power, 'on');
    assert.match((await p.trace(f))[0].trace[0], /left alone, set by hand a moment ago: lamp/);
    await p.pass(60, [lamp, other]); await post(key, {});
    assert.ok(await isSet(lamp, 'power', 'off'));
    // The same for exactly the same "to": the Workflow does not simply write over it.
    await p.put('desired', { to: ['light'], set: { power: 'on' } }); await post(key, {}); await p.nap();
    assert.deepEqual((await p.get('progress', { to: '["light"]' })).not.length, 2); // neither has told its State
    assert.equal((await p.get(`devices/${lamp.id}`)).desired.power, 'on');
  });
  it('home: a phone comes home in the evening, once however often it says so; at noon nothing happens', async () => {
    const p = await open(), lamp = await p.joined('porch', [], { silence: 86400 * 30 });
    const f = await p.flow({ name: 'home', when: { hook: 'owntracks', place: 'home', event: 'arrived' }, steps: [{ check: { between: ['17:00', '06:00'] } }, { desired: { to: lamp.id, set: { power: 'on' } } }] }), { key } = await p.put(`flows/${f}/key`);
    const says = async (event, desc = 'home') => post(key, { _type: 'transition', event, desc, tid: 'ab', tst: Math.floor(await p.time()) });
    await p.at('12:00'); await says('enter'); await says('leave'); await says('enter', 'office');
    assert.equal((await p.trace(f)).length, 1); assert.equal(lamp.desired?.power, undefined);
    await p.at('19:00'); const same = { _type: 'transition', event: 'enter', desc: 'home', tid: 'ab', tst: Math.floor(await p.time()) };
    assert.deepEqual([await post(key, same), await post(key, same)], [{ ok: true }, { ok: true }]);
    assert.ok(await isSet(lamp, 'power', 'on')); assert.equal((await p.trace(f)).length, 2);
    assert.equal(await post(key.slice(0, -2) + (key.endsWith('AA') ? 'BB' : 'AA'), same), null, 'a made-up key');
    const { key: fresh } = await p.put(`flows/${f}/key`);
    assert.equal(await post(key, same), null, 'the old key'); assert.deepEqual(await post(fresh, 'x'), { ok: true });
  });
  it('field: hot for 15 minutes, told once by the clock alone, and the fan runs; fine for five, and it is over', async () => {
    const p = await open(), house = (await p.put('datasets', { name: 'house 1' })).id;
    const s = []; for (const n of [1, 2]) s.push(await p.device(`sensor ${n}`, ['house 1'], { dataset: house, silence: 7200 }));
    const fan = await p.joined('fan', ['house 1', 'fan'], { silence: 7200 });
    await p.flow({ name: 'too hot', when: { of: ['house 1'], point: 'temp', above: 32, back: 1, for: '15m', calm: '5m' }, steps: [{ desired: { to: ['house 1', 'fan'], set: { fan: 'on' } } }, { notify: { text: '{{dataset}}: {{value}}' } }], after: [{ desired: { to: ['house 1', 'fan'], set: { fan: 'off' } } }, { notify: { text: '{{dataset}} is fine' } }] });
    await post(s[0].key, { now: { temp: 35 } }); await p.nap(); await post(s[1].key, { now: { temp: 30 } }); // the hottest counts
    await p.skip(14); assert.equal(fan.desired.fan, undefined);
    await p.skip(2); assert.ok(await isSet(fan, 'fan', 'on')); assert.deepEqual(await p.told(), ['house 1: 35']);
    await post(s[0].key, { now: { temp: 31.5 } }); await p.skip(10);
    assert.equal(fan.desired.fan, 'on', 'half a degree under the line is not over yet');
    await post(s[0].key, { now: { temp: 29 } }); await p.skip(4); assert.equal(fan.desired.fan, 'on');
    await p.skip(2); assert.ok(await isSet(fan, 'fan', 'off')); assert.deepEqual(await p.told(), ['house 1: 35', 'house 1 is fine']);
  });
  it('field: a broken sensor is replaced: the old key is dead; name, group and record go on', async () => {
    const p = await open(), a = await p.device('soil 3', ['field']);
    await post(a.key, { boot: 1, n: 1, rows: { ago: [120, 60], soil: [40, 41] } });
    const { key } = await p.put(`devices/${a.id}/key`); await p.nap();
    assert.equal(await post(a.key, { now: { soil: 0 } }), null, 'the old key');
    await post(key, { boot: 7, n: 1, rows: { soil: [42] } });
    const d = (await p.get('devices')).devices[0], t = await p.time();
    assert.deepEqual([d.name, d.tags], ['soil 3', ['field']]);
    assert.deepEqual((await p.get(`datasets/${d.dataset}/points`, { name: 'soil', from: t - 900, to: t + 60 })).points.map((x) => x[1]), [40, 41, 42]);
  });
  it('field: one that has stopped talking is told by name, once, and when it is back', async () => {
    const p = await open(), a = await p.device('tank', ['field']), b = await p.device('gate', ['field']);
    await p.flow({ name: 'silent', when: { of: 'all', silent: true }, steps: [{ notify: { text: '{{device}} does not answer' } }], after: [{ notify: { text: '{{device}} is back' } }] });
    await post(a.key, {}); await post(b.key, {}); await p.pass(60, [a]);
    assert.deepEqual(await p.told(), ['gate does not answer']);
    await post(b.key, {}); assert.deepEqual(await p.told(), ['gate does not answer', 'gate is back']);
    assert.deepEqual((await p.log('silent')).map((e) => [e.name, e.kind]), [['gate', 'place']]);
  });
  it('mountain: a relay brings six hours for three, twice, by a slow clock: all there once, at the right times', async () => {
    const p = await open(), relay = await p.device('relay', [], { silence: 86400 }), kids = [];
    for (const n of [1, 2, 3]) kids.push(await p.device(`c${n}`, ['hill'], { via: relay.id, silence: 86400 }));
    await p.put('desired', { to: ['hill'], set: { every: 600, led: 'off' } });
    const rows = (k) => ({ n: 1, boot: 1, rows: { ago: Array.from({ length: 36 }, (_, i) => (35 - i) * 600), rain: Array.from({ length: 36 }, (_, i) => i * k) } });
    const msg = { from: { c1: rows(1), c2: rows(2), c3: rows(3) } }, t = await p.time(), out = await post(relay.key, msg), heard = await p.time(); // it was heard somewhere between the two
    assert.deepEqual(out.from.c2, { ack: 36, kept: 36, every: 600, desired: { led: 'off' } });
    await p.nap(); await post(relay.key, msg);
    const set = async (name) => (await p.get('devices')).devices.find((d) => d.name === name).dataset;
    const read = async (name, from, to) => (await p.get(`datasets/${await set(name)}/points`, { name: 'rain', from, to })).points;
    const got = await read('c2', t - 7 * 3600, t + 60);
    assert.equal(got.length, 36); assert.ok(got.every(([at, v], i) => v === i * 2 && at + (35 - i) * 600 >= t - 1 && at + (35 - i) * 600 <= heard + 1));
    // An old card: twenty days ago, kept at its time; and nobody is alarmed by it.
    const f = await p.flow({ name: 'rain', when: { of: ['hill'], point: 'rain', above: 90 }, steps: [{ notify: { text: 'rain' } }] });
    await post(relay.key, { from: { c1: { n: 37, boot: 1, rows: { ago: [20 * 86400], rain: [99] } } } });
    assert.equal((await read('c1', t - 21 * 86400, t - 19 * 86400)).length, 1); assert.deepEqual(await p.trace(f), []);
    // One nobody knows waits for a yes. One that is not behind this relay cannot be spoken for.
    const alone = await p.device('gate'); await post(relay.key, { from: { stray: rows(1), gate: { state: { open: true } } } });
    let all = (await p.get('devices')).devices; const stray = all.find((d) => d.name === 'stray');
    assert.equal(stray.waiting, true); assert.equal(all.find((d) => d.id === alone.id).state, null);
    assert.equal(all.filter((d) => d.name === 'gate').length, 2, 'another "gate", behind the relay, waiting');
    await p.put(`devices/${stray.id}`, { name: 'slope 4' }); await p.put(`devices/${stray.id}/approve`); await post(relay.key, { from: { stray: rows(1) } });
    assert.equal((await read('slope 4', t - 7 * 3600, t + 600)).length, 36, 'renamed, and still found by what the relay calls it');
    // A visit after ten hours by a clock 3% slow: the values are spread over the real time.
    const slow = await p.device('peak', [], { silence: 86400 * 2 }), first = await p.time(); await post(slow.key, {}); const then = await p.time(); await p.skip(600);
    const now = await p.time(); await post(slow.key, { n: 1, boot: 1, spoke: 36000 * 0.97, rows: { ago: [36000 * 0.97, 0], temp: [1, 2] } });
    const peak = (await p.get(`datasets/${await set('peak')}/points`, { name: 'temp', from: now - 40000, to: now + 60 })).points;
    assert.ok(peak[0][0] >= first - 2 && peak[0][0] <= then + 2, `${peak[0][0] - first}: the older one was measured when it last spoke`);
  });
  it('shops: all screens change with one row; who is behind is named, and catches up; an exception stays', async () => {
    const p = await open(), one = await p.joined('screen 1', ['screen', 'shop 1']), two = await p.joined('screen 2', ['screen', 'shop 2']), third = await p.device('screen 3', ['screen', 'shop 3']);
    const before = await p.rows(), r = await p.put('desired', { to: ['screen'], set: { picture: 'summer' } }), cost = await p.rows() - before;
    assert.deepEqual([r.of, r.now], [3, 2]); assert.ok(cost <= 6, `rows ${cost}`);
    for (const d of [one, two]) { assert.ok(await isSet(d, 'picture', 'summer')); await d.say({ state: { picture: 'summer' } }); }
    await p.nap();
    const progress = () => p.get('progress', { to: '["screen"]' });
    assert.deepEqual((await progress()).not.map((d) => d.name), ['screen 3']);
    const three = await p.link(third.key); assert.ok(await isSet(three, 'picture', 'summer')); await three.say({ state: { picture: 'summer' } });
    assert.equal((await progress()).same, 3);
    await p.put('desired', { to: ['screen', 'shop 2'], set: { picture: 'opening day' } }); await p.nap();
    const all = await p.put('desired', { to: ['screen'], set: { picture: 'autumn' }, keep: true });
    assert.ok(await isSet(one, 'picture', 'autumn')); assert.equal(two.desired.picture, 'opening day'); assert.deepEqual(all.changes, []);
    const said = await p.put('desired', { to: ['shop 2'], set: { picture: 'closed' } });
    assert.deepEqual(said.changes.map((c) => [c.device, c.was]), [['screen 2', 'opening day']], 'said at once: this was something else');
    await p.put('desired/unsay', { to: ['shop 2'], key: 'picture' }); assert.ok(await isSet(two, 'picture', 'opening day'), 'taken back: what was said before counts');
  });
  it('shops: a ranking on all screens, drawn again when a value changes', async () => {
    const p = await open(), screen = await p.joined('screen', ['screen']), shops = [];
    for (const n of [1, 2, 3]) shops.push(await p.device(`shop ${n}`, ['counter']));
    await p.put('boards', { name: 'guests', of: ['counter'], point: 'guests', to: ['screen'] });
    for (const [i, v] of [[0, 12], [1, 40], [2, 25]]) await post(shops[i].key, { now: { guests: v } });
    await p.skip(1);
    assert.ok(await until(() => screen.show.guests?.[2]?.[1] === 12), JSON.stringify(screen.show)); assert.deepEqual(screen.show.guests, [['shop 2', 40], ['shop 3', 25], ['shop 1', 12]]);
    await post(shops[0].key, { now: { guests: 50 } }); await p.skip(1);
    assert.ok(await until(() => screen.show.guests[0][0] === 'shop 1'));
    const late = await p.joined('screen 2', ['screen']); assert.ok(await until(() => late.show.guests?.[0][1] === 50));
    await p.put('boards', { name: 'all', of: 'all', point: 'guests', to: ['screen'] }); await p.skip(1);
    assert.deepEqual((await p.get('datasets')).datasets.map((d) => Object.keys(d.names)).sort(), [[], [], ['guests'], ['guests'], ['guests']], 'one that never told a value has none');
  });
  it('factory: twelve machines join by themselves; values wait in the connection and are not lost; the total is right', async () => {
    const p = await open(), join = await p.put('joining', { many: 12, hours: 1, tags: ['machine'] }), keys = [];
    for (let i = 0; i < 12; i++) keys.push((await post(join.key, { chip: `aa:${i}`, name: `m${i}` })).key);
    assert.equal(await post(join.key, { chip: 'one more' }), null); assert.ok((await post(join.key, { chip: 'aa:3' })).wait, 'one that says it is ours is not let in');
    const m = await Promise.all(keys.map((k) => p.link(k))), wall = await p.joined('wall');
    await p.put('boards', { name: 'made', of: ['machine'], point: 'made', total: true, to: wall.id });
    const before = await p.rows(), n = m.map(() => 0);
    const round = (k) => Promise.all(m.map((d, i) => d.say({ boot: 1, n: ++n[i], have: 1, rows: { made: [k * 10 + i] } })));
    for (let k = 1; k <= 3; k++) await round(k);
    const cost = await p.rows() - before;
    assert.ok(cost <= 3, `36 messages with values wrote ${cost} rows`);
    await p.nap(); for (let k = 4; k <= 5; k++) await round(k);
    await p.skip(1); assert.ok(await until(() => wall.show.made?.[0]?.[1] === 12 * 50 + 66, 60), JSON.stringify(wall.show));
    const m4 = (await p.get('devices')).devices.find((d) => d.name === 'm4'), t = await p.time(), read = async () => (await p.get(`datasets/${m4.dataset}/points`, { name: 'made', from: t - 900, to: t + 900 })).points.map((x) => x[1]);
    assert.deepEqual(await read(), [14, 24, 34, 44, 54]);
    m[4].ws.terminate(); assert.ok(await until(async () => !(await p.get(`devices/${m4.id}`)).connected)); assert.deepEqual(await read(), [14, 24, 34, 44, 54]);
  });
  it('what a day really takes is counted, across sleeps, and costs no rows of its own', async () => {
    const p = await open(), used = async (id) => JSON.parse((await inside(p.ns, 'raw', 'SELECT used FROM device WHERE id = ?', id))[0].used), day = async () => (await inside(p.ns, 'day')).used;
    // Nothing fell out of memory yet: what was counted is what was written.
    const visitor = await p.device('visitor'), wired = await p.joined('wired');
    for (let n = 1; n <= 3; n++) { await post(visitor.key, { now: { temp: n } }); await wired.say({ now: { temp: n } }); }
    const all = await p.rows(), seen = (await day()).today.rowsWritten; assert.ok(Math.abs(all - seen) <= 2, `${seen} counted, ${all} written`);
    const read = (await day()).today.rowsRead; assert.ok(read > 0 && read < 2000, `rows read are counted too (a trial): ${read}`);
    // And with a sleep between any two.
    for (let n = 4; n <= 8; n++) { await p.nap(); await post(visitor.key, { now: { temp: n } }); await p.nap(); await wired.say({ now: { temp: n } }); }
    const v = await used(visitor.id); assert.deepEqual([v.w, v.o, v.m], [8, 8, 0]); assert.ok(v.r >= 16 && v.r <= 30, `rows ${v.r}`);
    wired.ws.close(); assert.ok(await until(async () => (await used(wired.id)).m === 8)); assert.deepEqual([(await used(wired.id)).w, (await used(wired.id)).o], [1, 1]);
    const before = (await day()).today; await p.skip(24 * 60); await post(visitor.key, {});
    const next = await day(); assert.ok(next.yesterday.workerRequests >= before.workerRequests && next.today.workerRequests < before.workerRequests, JSON.stringify([before, next]));
    // Most of the day is gone: told once, however often it is looked at.
    await inside(p.ns, 'raw', 'UPDATE device SET used = json_set(used, \'$.r\', 85000) WHERE id = ?', visitor.id); await p.crash();
    const told = async () => (await inside('home', 'what', p.ns)).filter((m) => m.say?.[0] === 'used').map((m) => m.say[1]);
    for (let n = 0; n < 3; n++) { await post(visitor.key, {}); await p.nap(); }
    assert.ok(await until(async () => (await told()).length)); assert.deepEqual([await told(), (await day()).most[0].name], [[85], 'visitor']);
  });
  it('a device goes to another place with the key it has: nothing is lost, sent twice, or opened to programs by it', async () => {
    const a = await open(), b = await open(), c = await open(), d = await a.joined('door', ['door'], { silence: 86400 }), v = await a.device('visitor'), relay = await a.device('relay'); await a.device('behind', [], { via: relay.id });
    const move = async (from, to, id) => { const p = await inside(from.ns, 'packed', id), there = await inside(to.ns, 'arrive', p, 'owner', 'A'); await inside(from.ns, 'leftFor', id, to.ns, there, 'B', 'owner'); return there; };
    await a.put('guards', { to: ['door'], name: 'lock' }); await a.put('desired', { to: d.id, set: { led: 'on' } });
    const rows = (from, to) => ({ boot: 5, n: from, have: from, rows: { ago: Array.from({ length: to - from + 1 }, (_, i) => to - from - i), v: Array.from({ length: to - from + 1 }, (_, i) => from + i) } });
    await d.say({ ...rows(1, 3), state: { lock: 'shut' } }); await a.nap();
    assert.deepEqual(await inside(a.ns, 'packed', relay.id), { stays: true }); assert.equal(await inside(a.ns, 'packed', 'dnothing'), null);
    const there = await move(a, b, d.id); assert.ok(await until(() => d.closed === 4003), String(d.closed));
    // The same address. What it had said is known: said again, it is not taken twice.
    const again = await b.link(d.key), r = await again.say(rows(3, 5)); assert.deepEqual([r.ack, again.desired], [5, { led: 'on' }]);
    const list = async (p) => { const set = (await p.get('datasets')).datasets.find((s) => s.name === 'door'), t = await p.time(); return (await p.get(`datasets/${set.id}/points`, { name: 'v', from: t - 900, to: t + 60 })).points.map((x) => x[1]); };
    assert.deepEqual([await list(a), await list(b)], [[1, 2, 3], [4, 5]]);
    const now = await b.get(`devices/${there}`); assert.deepEqual([now.name, now.tags, now.state, now.connected], ['door', ['door'], { lock: 'shut' }, true]); assert.equal((await a.ask('GET', `devices/${d.id}`)).status, 404);
    const f = await b.ask('POST', 'flows', { name: 'open it', when: { every: '1h' }, steps: [{ desired: { to: there, set: { lock: 'open' } } }] }); assert.equal(f.status, 400, 'still only a person');
    // On again, twice, and by visits; a wrong key learns nothing; a new key ends the old one here too.
    const v2 = await move(a, b, v.id), v3 = await move(b, c, v2); assert.equal((await post(v.key, { state: { x: 1 } })).every, 60); assert.deepEqual((await c.get(`devices/${v3}`)).state, { x: 1 });
    const file = await c.ask('POST', 'files', null, {}); assert.equal(file.status, 400);
    const fresh = await c.put(`devices/${v3}/key`); assert.equal(await post(v.key, {}), null); assert.equal((await post(fresh.key, {})).every, 60);
  });
  it('factory: a machine stops: the other system is called, again if it does not answer; a refusal is told', async () => {
    const p = await open(), m = await p.joined('press', [], { silence: 86400 });
    const call = (host) => ({ call: { url: `https://${host}.example/api`, headers: { Authorization: 'Bearer {{secret.TOKEN}}' }, body: { machine: '{{device}}', why: '{{state.why}}' } } });
    const f = await p.flow({ name: 'stopped', when: { of: m.id, state: 'run', is: false }, steps: [call('later'), call('works'), { notify: { text: 'told the other system' } }] });
    await m.say({ state: { run: false, why: '{{secret.TOKEN}}' } }); await p.nap();
    assert.ok(await until(async () => { await sleep(100); if ((await p.trace(f))[0].status === 'complete') return true; await p.skip(1); return false; }), JSON.stringify(await p.trace(f)));
    assert.deepEqual((await p.trace(f))[0].trace, ['steps.1 call: it answered 503: again later', 'steps.1 call: it answered 503: again later', 'steps.1 call: answered 200', 'steps.2 call: answered 200', 'steps.3 notify: told']);
    const calls = (await inside('home', 'what', f)).filter((c) => c.url.includes('later'));
    assert.equal(new Set(calls.map((c) => c.key)).size, 1, 'the same key each time'); assert.equal(calls[0].body.why, '{ {secret.TOKEN}}', 'a device cannot ask for a Secret');
    const g = await p.flow({ name: 'no', when: { of: m.id, event: 'x' }, steps: [call('refuses')] }); await m.say({ events: [{ type: 'x' }] });
    assert.ok(await until(async () => (await p.trace(g))[0]?.status === 'failed')); assert.ok((await p.told()).includes('A Step failed: steps.1 call'));
    // One that never answers is tried four times: half a minute, a minute, a minute and a half apart. Then it is given up, and told.
    const h = await p.flow({ name: 'never', when: { of: m.id, event: 'y' }, steps: [call('never')] }); await m.say({ events: [{ type: 'y' }] }); await p.nap();
    assert.ok(await until(async () => { await sleep(100); if ((await p.trace(h))[0]?.status === 'failed') return true; await p.skip(0.25); return false; }, 180), JSON.stringify(await p.trace(h)));
    const tried = (await p.get(`flows/${h}`)).runs[0].trace, gaps = tried.slice(1).map((t, i) => t.at - tried[i].at);
    assert.deepEqual(tried.map((t) => t.what), ['it answered 503: again later', 'it answered 503: again later', 'it answered 503: again later', 'gave up after 4 tries: it answered 503']);
    assert.ok(gaps.every((g, i) => g >= 30 * (i + 1) && g < 30 * (i + 1) + 30), `${gaps}`); assert.equal((await inside('home', 'what', h)).length, 4);
  });
  it('a Command to a group: who was there gets it, once; who came later does not; who has done it is known; it ends', async () => {
    const p = await open(), one = await p.joined('bell 1', ['bell']), b = await p.device('bell 2', ['bell']);
    const c = await p.put('commands', { to: ['bell'], name: 'ring', args: { times: 2 } }); assert.deepEqual([c.of, c.now], [2, 1]); await p.nap();
    const late = await p.joined('bell 3', ['bell']), two = await p.link(b.key);
    assert.ok(await until(() => one.commands.length === 1 && two.commands.length === 1)); assert.equal(late.commands.length, 0);
    await one.say({ done: [{ id: c.id, result: 'rang' }] });
    assert.deepEqual((await p.get(`commands/${c.id}`)).devices.map((d) => [d.name, d.result]), [['bell 1', 'rang'], ['bell 2', null]]);
    await p.skip(2); const again = await p.link(b.key); await again.say({}); assert.equal(again.commands.length, 0, 'too late: not given any more');
  });
  it('one gone wild is cut off, and the others go on', async () => {
    const p = await open(), bad = await p.joined('wild'), good = await p.joined('good');
    // It goes on and on until the hub has had enough, and much more is on its way by then: that must cost nothing.
    // (On a busy machine the first hundred may take longer than the ten seconds they are counted in.)
    const before = await p.rows(), cut = () => p.log('cut off');
    assert.ok(await until(async () => { for (let i = 0; i < 150; i++) bad.ws.send('{}'); return (await cut()).length; }, 40)); for (let i = 0; i < 1000; i++) bad.ws.send('{}');
    assert.ok(await until(() => bad.closed === 4008, 40), String(bad.closed)); assert.equal((await cut()).length, 1); assert.ok(await p.rows() - before < 20, `rows ${await p.rows() - before}`);
    assert.ok((await good.say({})).msg);
    assert.ok(await until(async () => (await Promise.all(Array.from({ length: 110 }, () => post(good.key, {})))).some((r) => r?.error === 'too many'), 40), 'by visits too');
  });
  it('torn down as it stood: what the device still holds comes again, once; nobody is called silent for it', async () => {
    const p = await open(), { key, id } = await p.device('gauge'), set = (await p.get(`devices/${id}`)).dataset;
    const read = async () => { const t = await p.time(); return (await p.get(`datasets/${set}/points`, { name: 'v', from: t - 900, to: t + 60 })).points.map((x) => x[1]); };
    const rows = (from, to, have) => ({ boot: 5, n: from, have, rows: { ago: Array.from({ length: to - from + 1 }, (_, i) => to - from - i), v: Array.from({ length: to - from + 1 }, (_, i) => from + i) } });
    let d = await p.link(key), r = await d.say(rows(1, 3, 1)); assert.deepEqual([r.ack, r.kept], [3, 0], 'heard, not yet kept');
    await p.crash(); assert.ok(await until(() => d.closed !== null)); d = await p.link(key);
    const forgot = (await read()).length === 0; r = await d.say(rows(4, 5, 1)); assert.equal(r.ack, forgot ? 0 : 5);
    if (forgot) await d.say(rows(1, 5, 1)); assert.deepEqual(await read(), [1, 2, 3, 4, 5]);
    r = await d.say({ ...rows(6, 6, 1), full: true }); assert.deepEqual([r.ack, r.kept], [6, 6]);
    r = await d.say(rows(9, 9, 9)); assert.deepEqual([r.ack, r.kept], [9, 6], 'what it no longer has is not asked for');
    const e = await p.link(key); await e.say(rows(7, 10, 7)); await p.nap(); assert.deepEqual(await read(), [1, 2, 3, 4, 5, 6, 9, 10]);
    // A visit while it is connected: the same numbers go on.
    r = await post(key, rows(10, 11, 10)); assert.deepEqual([r.ack, r.kept], [11, 11]); await e.say(rows(11, 12, 11)); assert.deepEqual((await read()).slice(-3), [10, 11, 12]);
    const away = await p.joined('away'); await p.crash(); await p.get(''); const back = await p.link(key); await p.pass(15, [back]);
    assert.deepEqual((await p.log('silent')).map((x) => x.name), ['away']); assert.ok(away.closed !== null);
  });
  it('two in one Dataset, one connected and one that visits: after a sleep, both still count', async () => {
    const p = await open(), set = (await p.put('datasets', { name: 'room' })).id, on = await p.joined('a', [], { dataset: set, silence: 7200 }), b = await p.device('b', [], { dataset: set, silence: 7200 });
    await p.flow({ name: 'cold', when: { in: set, point: 'temp', below: 5 }, steps: [{ notify: { text: 'cold: {{value}}' } }], after: [{ notify: { text: 'fine' } }] });
    await post(b.key, { now: { temp: 3 } }); assert.deepEqual(await p.told(), ['cold: 3']);
    await on.say({ now: { temp: 20 } }); await p.nap(); await on.say({ now: { temp: 21 } });
    assert.deepEqual(await p.told(), ['cold: 3'], 'the other one is still cold');
    await post(b.key, { now: { temp: 6 } }); assert.deepEqual(await p.told(), ['cold: 3', 'fine']);
  });
  it('Steps: a branch, a wait that ends early or at its limit, what is so already, by hand', async () => {
    const p = await open(), door = await p.joined('door', [], { silence: 86400 }), lamp = await p.joined('lamp', [], { silence: 86400 });
    const f = await p.flow({ name: 'visit', when: { of: door.id, event: 'open' }, steps: [
      { branch: { if: { of: lamp.id, state: 'power', is: 'on' }, then: [{ notify: { text: 'it was on' } }], else: [{ command: { to: lamp.id, name: 'on' } }, { wait: { limit: '1m', until: { of: lamp.id, state: 'power', is: 'on' }, onEvent: 'continue', onLimit: 'stop' } }] } },
      { wait: { limit: '10m', until: { of: 'this', event: 'open' }, onEvent: 'stop' } }, { notify: { text: 'ten quiet minutes' } }] });
    await door.say({ events: [{ type: 'open' }] }); await p.nap(); assert.ok(await until(() => lamp.commands.length === 1));
    await lamp.say({ state: { power: 'on' }, done: [lamp.commands[0].id] }); await p.skip(5); await door.say({ events: [{ type: 'open' }] }); await p.skip(11);
    const [second, first] = await p.trace(f);
    assert.deepEqual([first.status, second.status], ['stopped', 'complete']); assert.deepEqual(await p.told(), ['it was on', 'ten quiet minutes']);
    assert.match(first.trace.join(), /steps\.1\.else\.2 wait: lamp: the State is so: went on/); assert.match(first.trace.at(-1), /door: "open": stopped/);
    await door.say({ events: [{ type: 'open' }] }); const run = (await p.trace(f))[0]; assert.equal(run.status, 'waiting');
    await p.put(`flows/${f}/cancel`, { run: run.id }); assert.equal((await p.trace(f))[0].status, 'stopped');
  });
  it('Workflows that set each other off are stopped; an old Event is kept, and starts nothing', async () => {
    const p = await open(), a = await p.joined('a', [], { silence: 86400 }), b = await p.joined('b', [], { silence: 86400 });
    for (const [x, y] of [[a, b], [b, a]]) await p.flow({ name: `${x.id}`, when: { of: x.id, event: 'turned' }, steps: [{ command: { to: y.id, name: 'turn' } }] });
    const turn = async (d) => { const c = d.commands.at(-1); await d.say({ done: [c.id], events: [{ type: 'turned' }] }); };
    await a.say({ events: [{ type: 'turned' }] });
    let n = 0; for (; n < 20; n++) { const d = n % 2 ? a : b, had = d.turns ?? 0; if (!(await until(() => d.commands.length > had, 1))) break; d.turns = d.commands.length; await turn(d); }
    assert.equal(n, 5, 'five deep, no further');
    const f = await p.flow({ name: 'old', when: { of: a.id, event: 'late' }, steps: [{ notify: { text: 'late' } }] });
    await a.say({ events: [{ type: 'late', ago: 3600 }] }); assert.deepEqual(await p.told(), []); assert.equal((await p.trace(f))[0].status, 'old');
    assert.equal((await p.log('late')).length, 1);
  });
  it('what starts a Workflow may carry much: the short parts of it can still be told, and nothing breaks', async () => {
    const p = await open(), d = await p.joined('gate');
    const f = await p.flow({ name: 'came', when: { of: d.id, event: 'read' }, steps: [{ notify: { text: '{{data.who}}: {{data.card}}' } }] }), g = await p.flow({ name: 'door', when: { of: d.id, state: 'door', is: 'open' }, steps: [{ notify: { text: '{{state.door}}' } }] });
    assert.ok((await d.say({ events: [{ type: 'read', id: 1, data: { log: 'x'.repeat(1500), who: 'Ann', card: 7 } }], state: { note: 'y'.repeat(1500), door: 'open' } })).msg);
    assert.deepEqual((await p.told()).sort(), ['Ann: 7', 'open']);
    for (const id of [f, g]) assert.equal((await p.trace(id))[0].status, 'complete');
    await p.nap(); assert.ok((await p.get(`flows/${f}`)).runs[0].data.length <= 1000);
  });
  it('the front door: what is marked "only by hand" no Workflow and no program does; to mark it, or no longer, moves nothing', async () => {
    const p = await open(), button = await p.joined('button'), door = await p.joined('front door', ['locks']), shed = await p.joined('shed', ['locks']);
    const APP = { id: `a${'x'.repeat(11)}`, kind: 'app' }, lock = async (d) => (await p.get(`devices/${d.id}`)).desired.lock;
    const flow = (event, value, more = []) => p.flow({ name: event, when: { of: button.id, event }, steps: [{ desired: { to: ['locks'], set: { lock: value } } }, ...more] });
    await flow('evening', 'closed'); const morning = await flow('morning', 'open', [{ command: { to: ['locks'], name: 'unlatch' } }]);
    await button.say({ events: [{ type: 'evening', id: 1 }] }); assert.ok(await isSet(door, 'lock', 'closed'));
    for (const name of ['lock', 'unlatch']) await p.put('guards', { to: door.id, name });
    assert.equal(await lock(door), 'closed', 'as the Workflow had left it');
    await p.nap(); await button.say({ events: [{ type: 'morning', id: 2 }] });
    assert.ok(await isSet(shed, 'lock', 'open')); assert.deepEqual([await lock(door), door.commands.length, shed.commands.length], ['closed', 0, 1]);
    assert.deepEqual((await p.trace(morning))[0].trace, ['steps.1 desired: set: 2 device(s), 2 connected; only a person may do this to: front door', 'steps.2 command: Command 1: 1 device(s), 1 connected; only a person may do this to: front door']);
    // A program: turned away, or told whom it did not reach.
    assert.equal((await p.ask('POST', 'desired', { to: door.id, set: { lock: 'open' } }, { who: APP })).status, 403); assert.equal((await p.ask('POST', 'commands', { to: door.id, name: 'unlatch' }, { who: APP })).status, 403);
    assert.deepEqual((await p.ask('POST', 'desired', { to: 'all', set: { lock: 'open' } }, { who: APP })).body.guarded, ['front door']); assert.equal(await lock(door), 'closed');
    // A person may. What they said to the group still holds for the door, after a program has said something else to the same group.
    await p.put('desired', { to: ['locks'], set: { lock: 'ajar' } }); assert.ok(await isSet(door, 'lock', 'ajar'));
    await p.skip(20); await button.say({ events: [{ type: 'morning', id: 3 }] }); assert.ok(await isSet(shed, 'lock', 'open')); assert.equal(await lock(door), 'ajar');
    // It goes by who is meant now: one that gets the tag later is covered, too. And a Workflow that could do nothing else is not kept.
    await p.put('guards', { to: ['outside'], name: 'light' }); const late = await p.joined('gate', ['outside']);
    assert.deepEqual((await p.ask('POST', 'desired', { to: late.id, set: { light: 'on' } }, { who: APP })).status, 403);
    for (const [step, name] of [[{ desired: { to: ['outside'], set: { light: 'on' } } }, 'light'], [{ command: { to: door.id, name: 'unlatch' } }, 'unlatch']]) assert.deepEqual(await p.ask('POST', 'flows', { name: 'x', when: { every: '1h' }, steps: [step] }), { status: 400, body: { error: `only a person may do this: ${name}` } });
    await p.put('guards/remove', { to: door.id, name: 'lock' }); await p.nap(); assert.equal(await lock(door), 'ajar', 'the older saying of the Workflow does not come through');
    await p.skip(20); await button.say({ events: [{ type: 'evening', id: 4 }] }); assert.ok(await isSet(door, 'lock', 'closed'));
    assert.deepEqual((await p.get('guards')).guards, [{ to: door.id, name: 'unlatch' }, { to: ['outside'], name: 'light' }]);
    await p.put(`devices/${door.id}/remove`); assert.equal((await p.get('guards')).guards.length, 1);
    for (const bad of [{ to: 'all', name: 'every' }, { to: 'all' }, { to: 'nobody', name: 'x' }]) assert.equal((await p.ask('POST', 'guards', bad)).status, 400);
  });
  it('a device that gets another tag: what is so counts for the Workflows it comes to, and no longer for those it leaves', async () => {
    const p = await open(), d = await p.joined('d', ['old'], { silence: 86400 });
    for (const g of ['old', 'new']) await p.flow({ name: g, when: { of: [g], state: 'door', is: 'open' }, steps: [{ notify: { text: `${g} open` } }, { wait: { limit: '1h' } }, { notify: { text: `${g} an hour` } }] });
    await d.say({ state: { door: 'open' } }); await p.nap(); await p.put(`devices/${d.id}`, { tags: ['new'] }); await p.skip(90);
    assert.deepEqual(await p.told(), ['old open', 'new open', 'new an hour']);
    await p.put(`devices/${d.id}/remove`); assert.equal(d.closed ?? (await until(() => d.closed) && d.closed), 4002); assert.equal((await p.get('devices')).devices.length, 0);
  });
  it('shops: a picture for every screen: part by part over the line, on from where it was, or as a whole for one that visits', async () => {
    const p = await open(), wall = await p.joined('wall', ['screen']), late = await p.device('late', ['screen']), bytes = randomBytes(100_000), name = `x${createHash('md5').update(bytes).digest('hex')}`;
    const put = (b, n) => p.ask('POST', 'files', { $bytes: b.toString('base64') }, { query: { name: n } }), say = (id) => p.ask('POST', 'desired', { to: ['screen'], set: { image: id } });
    assert.match((await say(name)).body.error, /no file/); assert.deepEqual((await put(bytes, 'winter.png')).body, { id: name, size: 100_000 }); await put(bytes, 'winter again.png');
    assert.equal((await say(name)).status, 200); assert.ok(await isSet(wall, 'image', name)); await p.nap();
    // It asks for three parts at a time; in the middle the line drops, and it goes on with a new one.
    const raw = (part) => Buffer.from(part.data, 'base64');
    const take = async (d, from, times) => {
      const got = [];
      for (let i = 0; i < times && from < bytes.length; i++) {
        const n = d.got.length, parts = () => d.got.slice(n).filter((m) => m.part).map((m) => m.part);
        await d.say({ want: { file: name, from, size: 5000, parts: 3 } }); assert.ok(await until(() => parts().length === 3 || parts().some((x) => x.from + raw(x).length === x.of)));
        for (const x of parts()) { assert.deepEqual([x.file, x.from, x.of], [name, from, 100_000]); got.push(raw(x)); from += raw(x).length; }
      }
      return Buffer.concat(got);
    };
    const some = await take(wall, 0, 2); wall.ws.terminate(); const again = await p.link(wall.key); await p.nap(); const rest = await take(again, some.length, 100); assert.ok(some.length > 0 && Buffer.concat([some, rest]).equals(bytes));
    await again.say({ want: { file: `x${'0'.repeat(32)}` } }); assert.ok(await until(() => again.got.some((m) => m.part?.gone))); await again.say({ state: { image: name } });
    // One that visits is told the same, and takes all of it, or the rest of it, with a GET.
    const at = (id, more) => fetch(`${base}/${late.key}/${id}`, more); assert.equal((await post(late.key, {})).desired.image, name);
    const whole = await at(name), part = await at(name, { headers: { Range: 'bytes=99000-' } }); assert.deepEqual([whole.status, whole.headers.get('Content-Length'), whole.headers.get('Content-Security-Policy')], [200, '100000', "default-src 'none'; sandbox"]); assert.ok(Buffer.from(await whole.arrayBuffer()).equals(bytes));
    assert.deepEqual([part.status, part.headers.get('Content-Range')], [206, 'bytes 99000-99999/100000']); assert.ok(Buffer.from(await part.arrayBuffer()).equals(bytes.subarray(99_000)));
    assert.deepEqual(await Promise.all([at(`x${'0'.repeat(32)}`), fetch(`${base}/${late.key.slice(0, -2)}xx/${name}`), at(name, { headers: { Range: 'bytes=100000-' } }), at('devices')].map(async (r) => (await r).status)), [404, 404, 404, 404]);
    // Who has it is seen like everything a device should be like. It stays as long as somebody should have it, or a Workflow says so.
    assert.deepEqual((({ of, same }) => [of, same])(await p.get('progress', { to: '["screen"]' })), [2, 1]); assert.deepEqual((await p.get('files')).files.map((f) => [f.name, f.size, f.uses]), [['winter again.png', 100_000, [['screen']]]]);
    const flow = { name: 'evening', when: { at: '18:00' }, steps: [{ desired: { to: ['screen'], set: { image: name } } }] }, f = await p.flow(flow); assert.match((await p.ask('POST', 'flows', { ...flow, steps: [{ desired: { to: 'all', set: { image: `x${'0'.repeat(32)}` } } }] })).body.error, /no file/);
    await p.put('desired/unsay', { to: ['screen'], key: 'image' }); assert.equal((await p.ask('POST', `files/${name}/remove`)).status, 409); await p.put(`flows/${f}/remove`);
    const q = await open(); await inside(q.ns, 'raw', 'DELETE FROM about WHERE key = ?', 'zone'); await inside(q.ns, 'into', await inside(p.ns, 'out')); assert.deepEqual((await q.get('files')).files.map((x) => x.size), [100_000]); // it goes along when everything goes out
    const there = await q.device('new', []); assert.ok(Buffer.from(await (await fetch(`${base}/${there.key}/${name}`)).arrayBuffer()).equals(bytes));
    await p.put(`files/${name}/remove`); assert.equal((await at(name)).status, 404); assert.equal((await inside(p.ns, 'raw', 'SELECT count(*) AS n FROM part'))[0].n, 0);
    assert.deepEqual([(await put(Buffer.alloc(0), 'nothing')).status, (await put(bytes, '')).status, (await p.ask('POST', 'files', { a: 1 }, { query: { name: 'x' } })).status], [400, 400, 400]);
  });
  it('factory: a new program little by little: one, a tenth, all; if one of them fails, it is taken back, and people hear of it', async () => {
    const p = await open(), id = (n) => `x${String(n).padStart(32, '0')}`, d = []; for (let i = 0; i < 21; i++) d.push(await p.device(`m${i}`, ['m'], { silence: 3600 }));
    for (const n of [1, 2, 3, 4]) await inside(p.ns, 'raw', 'INSERT INTO file (id, name, size, created) VALUES (?, ?, 1, 0)', id(n), `v${n}.bin`); await p.nap(); await p.put('desired', { to: ['m'], set: { program: id(1) } });
    let bad = null; const has = new Map(); // each of them runs what it was told, unless it is a bad one
    const all = async () => { for (const x of d) { const want = (await post(x.key, {})).desired.program; if (want === bad) await post(x.key, { boot: 1, events: [{ type: 'program-failed', id: want, data: { program: want, why: 'no' } }] }); else if (has.get(x.id) !== want) { has.set(x.id, want); await post(x.key, { state: { program: want } }); } } };
    const count = (n) => [...has.values()].filter((v) => v === id(n)).length, wait = async (min) => { for (; min > 0; min -= 5) { await p.skip(5); await all(); } }, give = (n, more = {}) => p.ask('POST', 'desired', { to: ['m'], set: { program: id(n) }, gradually: true, ...more });
    await all(); assert.equal(count(1), 21);
    assert.deepEqual((({ status, body: { of, told } }) => [status, of, told])(await give(2)), [200, 21, 1]); await all(); assert.equal(count(2), 1); await wait(5); assert.equal(count(2), 1, 'it waits a while, whether all goes well');
    await wait(10); assert.equal(count(2), 4, 'one, and a tenth'); assert.deepEqual((await p.get('rollouts')).rollouts.map((r) => [r.key, r.of, r.told, r.same]), [['program', 21, 4, 4]]);
    await wait(15); assert.equal(count(2), 21); assert.deepEqual((await p.get('rollouts')).rollouts, []); assert.deepEqual((await p.get('desired')).said.map((s) => s.to), [['m']], 'in the end it is as if it had been said at once');
    bad = id(3); await give(3); await all(); await wait(30); assert.equal(count(3), 0); assert.deepEqual((await p.told()).map((x) => x.replace(/m\d+/, 'm#')), ['Giving out v3.bin was stopped: it did not work on m#.']);
    assert.deepEqual((await p.get('desired')).said.map((s) => [s.to, s.value]), [[['m'], id(2)]], 'those who were told are told what they were told before'); assert.equal((await p.log('rollout stopped'))[0].data.why, 'it failed'); assert.equal((await p.log('program-failed')).length, 1);
    // By hand; by something said later; by silence.
    bad = null; const r = (await give(4)).body; await all(); assert.equal(count(4), 1); await p.put(`rollouts/${r.id}/stop`); await all(); assert.deepEqual([count(4), count(2)], [0, 21]);
    await give(4); await p.put('desired', { to: ['m'], set: { program: id(1) } }); await all(); await wait(30); assert.deepEqual([count(4), count(1)], [0, 21]);
    await give(4); const first = (await p.get('devices')).devices.find((x) => x.desired.program === id(4)); for (let i = 0; i < 13; i++) { await p.skip(5); for (const x of d) if (x.id !== first.id) await post(x.key, {}); } assert.match((await p.told()).at(-1), new RegExp(`v4.bin.*${first.name}\\.`)); assert.equal((await p.log('rollout stopped'))[0].data.why, 'it is silent');
    assert.deepEqual([(await give(4, { set: { program: id(4), x: 1 } })).status, (await p.ask('POST', 'desired', { to: ['nobody'], set: { x: 1 }, gradually: true })).status], [400, 409]);
  });
  it('everything out, and into another place: the same there, but for the keys; the devices come after it', async () => {
    const p = await open(), q = await open(), join = await p.put('joining', { many: 5, hours: 1, tags: ['m'] }), first = await post(join.key, { chip: 'aa', name: 'one' });
    await post(first.key, { state: { v: 1 }, now: { temp: 20 } }); await p.put('desired', { to: ['m'], set: { led: 'on' } });
    const f = await p.flow({ name: 'x', when: { of: ['m'], silent: true }, steps: [{ notify: { text: 'silent' } }] }); await p.put(`flows/${f}/key`);
    const out = await inside(p.ns, 'out');
    assert.ok(!JSON.stringify(out).includes(first.key.split('.')[2]) && out.filter((r) => r.table === 'device').every((r) => r.row.key === null));
    await inside(q.ns, 'raw', 'DELETE FROM about WHERE key = ?', 'zone'); await inside(q.ns, 'into', out); await q.nap();
    const [d] = (await q.get('devices')).devices; assert.deepEqual([d.name, d.tags, d.state, d.desired], ['one', ['m'], { v: 1 }, { led: 'on' }]);
    assert.equal(await inside(q.ns, 'time').then(() => q.get('')).then((s) => s.id), q.ns);
    const again = await post((await q.put('joining', { many: 5, hours: 1 })).key, { chip: 'aa' }); assert.ok(again.key.startsWith(q.ns));
    assert.deepEqual((await post(again.key, {})).desired, { led: 'on' }); assert.equal((await q.get('devices')).devices.length, 1);
    await assert.rejects(inside(q.ns, 'into', out), /something already/);
  });
  it('a Workflow tried before it is kept: when would it have started?', async () => {
    const p = await open(), d = await p.device('room', [], { silence: 7200 }), { dataset } = await p.get(`devices/${d.id}`);
    const temps = [20, 20, 33, 33, 33, 20, 33, 20, 20, 33, 33, 33]; // one every ten minutes
    await post(d.key, { boot: 1, n: 1, rows: { ago: temps.map((_, i) => (temps.length - 1 - i) * 600), temp: temps }, state: { door: 'open' }, events: [{ type: 'press' }, { type: 'press' }] });
    const ask = (when) => p.put('flows/try', { name: 'x', when, steps: [] }), now = await p.time(), ago = (x) => Math.round((now - x) / 60);
    const hot = await ask({ in: dataset, point: 'temp', above: 30, for: '15m' });
    assert.deepEqual([hot.count, hot.starts.map((s) => [ago(s.at), s.over && ago(s.over), s.value])], [2, [[5, null, 33], [75, 60, 33]]]);
    assert.equal((await ask({ in: dataset, point: 'temp', above: 30 })).count, 3); assert.equal((await ask({ of: d.id, event: 'press' })).count, 2); assert.equal((await ask({ of: 'all', state: 'door', is: 'open' })).count, 1);
    assert.equal((await ask({ every: '1h' })).count, 7 * 24); assert.ok((await ask({ hook: true })).cannot); assert.deepEqual((await p.get('flows')).flows, []); assert.deepEqual(await p.told(), []);
  });
  it('what is not taken leaves a trace: no number, no name, the 17th name; and milliseconds are refused', async () => {
    const p = await open(), { key, id } = await p.device('gauge'), set = (await p.get(`devices/${id}`)).dataset;
    assert.deepEqual((await post(key, { now: { temp: 21.5, Temp: 3, hum: '40' } })).dropped, { Temp: 'not a name', hum: 'not a number' });
    assert.equal((await post(key, { now: { temp: 22 } })).dropped, undefined);
    assert.deepEqual((await post(key, { now: Object.fromEntries(Array.from({ length: 18 }, (_, i) => [`v${i}`, i])) })).dropped, { v16: 'more than 16 names', v17: 'more than 16 names' });
    assert.equal((await post(key, { boot: 1, n: 1, have: 1, rows: { ago: [60, 0], temp: [null, 23] } })).dropped, undefined, 'nothing measured that time: no mistake');
    const told = await p.log('values dropped'); assert.ok(told.length === 1 || told.length === 2, 'once an hour'); assert.deepEqual(told.at(-1).data, { Temp: 'not a name', hum: 'not a number' });
    const t = await p.time();
    assert.equal((await p.ask('GET', `datasets/${set}/points`, null, { query: { name: 'temp', from: (t - 3600) * 1000, to: t * 1000 } })).status, 400, 'milliseconds');
    assert.deepEqual((await p.get(`datasets/${set}/points`, { name: 'temp', from: t - 3600, to: t + 60 })).points.map((x) => x[1]), [21.5, 22, 23]);
  });
  it('values that come too late start nothing, and that is written down', async () => {
    const p = await open(), { key, id } = await p.device('logger');
    const f = await p.flow({ name: 'hot', when: { of: id, point: 'temp', above: 30 }, steps: [{ notify: { text: 'hot' } }] });
    await post(key, { boot: 1, n: 1, have: 1, rows: { ago: [3600, 1800], temp: [40, 41] } });
    assert.deepEqual(await p.told(), []); assert.equal((await p.trace(f)).length, 0);
    const old = await p.log('too old to start'); assert.equal(old.length, 1); assert.ok(old[0].data.age >= 1800 && old[0].data.age < 1900, JSON.stringify(old[0].data));
    await post(key, { boot: 1, n: 3, have: 3, rows: { ago: [1800], hum: [50] } }); assert.ok((await p.log('too old to start')).length <= 2, 'what no Workflow looks at is only kept');
    await post(key, { now: { temp: 42 } }); assert.deepEqual(await p.told(), ['hot']);
  });
  it('two devices with one key cut each other off: after a few times that is written down, once', async () => {
    const p = await open(), d = await p.device('twin');
    let last = await p.link(d.key);
    for (let i = 0; i < 4; i++) { const was = last; last = await p.link(d.key); assert.ok(await until(() => was.closed === 4000), String(was.closed)); }
    const told = await p.log('same key twice'); assert.ok(told.length === 1 || told.length === 2); assert.ok(told.at(-1).data.times >= 3);
    assert.ok((await last.say({})).msg, 'the newest one goes on');
  });
  it('one part of the clock fails: the rest still happens, it is written down, and the clock rings again', async () => {
    const p = await open(), tank = await p.device('tank');
    const bad = await p.flow({ name: 'breaks', when: { every: '10m' }, steps: [{ notify: { text: 'never' } }] });
    await p.flow({ name: 'works', when: { every: '10m' }, steps: [{ notify: { text: 'tick' } }] });
    await p.flow({ name: 'silent', when: { of: 'all', silent: true }, steps: [{ notify: { text: '{{device}} does not answer' } }] });
    await inside(p.ns, 'raw', `CREATE TRIGGER breaks BEFORE INSERT ON run WHEN NEW.flow = '${bad}' BEGIN SELECT RAISE(ABORT, 'broken on purpose'); END`);
    await post(tank.key, {}); await p.skip(35);
    const told = await p.told(); assert.ok(told.filter((x) => x === 'tick').length >= 3, told.join()); assert.ok(told.includes('tank does not answer'), told.join()); assert.ok(!told.includes('never'));
    const failed = await p.log('clock failed'); assert.ok(failed.length >= 1); assert.equal(failed[0].data.what, `workflow ${bad}`); assert.match(failed[0].data.error, /broken on purpose/);
  });
  it('what does not make sense is turned away, with a reason', async () => {
    const p = await open(), d = await p.device('d'), no = async (status, ...a) => { const r = await p.ask(...a); assert.equal(r.status, status, `${a[1]}: ${JSON.stringify(r.body)}`); assert.ok(r.body.error); };
    await no(400, 'POST', 'devices', { name: '' }); await no(400, 'POST', 'devices', { name: 'x', tags: ['a,b'] }); await no(400, 'POST', 'devices', { name: 'x', dataset: 'snone' });
    await no(400, 'POST', `devices/${d.id}`, {}); await no(404, 'GET', 'devices/dxxxxxxxxxxx'); await no(404, 'GET', 'nothing'); await no(404, 'POST', `devices/${d.id}/dance`);
    await no(400, 'POST', 'desired', { to: 'dxxxxxxxxxxx', set: { a: 1 } }); await no(400, 'POST', 'desired', { to: 'all', set: {} }); await no(400, 'POST', 'commands', { to: 'all', name: 'Not a word' });
    await no(400, 'POST', 'flows', { name: 'x', when: { of: 'all', event: 'x' }, steps: [{ desired: { to: 'dxxxxxxxxxxx', set: { a: 1 } } }] });
    const call = { name: 'x', when: { every: '1h' }, steps: [{ call: { url: 'https://elsewhere.example/' } }] };
    await no(400, 'POST', 'flows', call); await no(403, 'POST', 'flows', call, { who: { ...OWNER, kind: 'person' } }); await no(400, 'POST', 'boards', { name: 'x' }); await no(400, 'POST', 'settings', { zone: 'Mars/Base' });
    assert.equal(await post('main.dxxxxxxxxxxx.aaaaaaaaaaaaaaaa.aaaaaaaaaaaaaaaaaaaaaa', {}), null); assert.deepEqual(await post(d.key, [1]).then((r) => r.error), 'not a message');
  });
});
