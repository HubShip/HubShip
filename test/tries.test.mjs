// What the list of uses (docs/research/use-case-catalog.ja.md) called "missing", made small in the provisional core to
// see whether it fits in what a Worker alone can do. Nothing here is decided: each scene says what was tried, and how
// far it went.
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { levelOf } from '../core/src/place/api.js';
import { nextTime } from '../core/src/place/flowdef.js';
import { base, inside, isSet, mf, open, post, until } from './place-stage.mjs';

after(() => mf.dispose());
const read = async (p, set, name, query = {}) => { const t = await p.time(); return p.get(`datasets/${set}/points`, { name, from: t - 3 * 86400 + 7200, to: t + 60, ...query }); };
/** A device that visits says these values, one every ten minutes. */
const each10 = async (p, d, name, values) => { for (const v of values) { await post(d.key, { now: { [name]: v } }); await p.skip(10); } };

describe('what was missing, tried small', { concurrency: 4 }, () => {
  it('paddies: levels that arrive through a network service are kept as each gauge\'s own, judged like any other, and missed when they stop', async () => {
    const p = await open(), g3 = await p.device('paddy-3', ['paddy'], { silence: 3 * 3600 }), g4 = await p.device('paddy-4', ['paddy'], { silence: 3 * 3600 }), set = (id) => p.get(`devices/${id}`).then((d) => d.dataset);
    // What the service sends is its own shape; the Workflow says where in it the gauge's name and its numbers are.
    const f = await p.flow({ name: 'from the network', when: { hook: true, take: { dev: 'end_device_ids.device_id', level: 'uplink_message.decoded_payload.level_cm', batt: 'uplink_message.decoded_payload.battery' } },
      steps: [{ keep: { as: { name: 'data.dev' }, values: { level: 'data.level' }, state: { battery: 'data.batt' } } }] }), { key } = await p.put(`flows/${f}/key`);
    await p.flow({ name: 'low water', when: { of: ['paddy'], point: 'level', below: 3, back: 1, for: '20m' }, steps: [{ notify: { text: '{{dataset}} is down to {{value}} cm' } }] });
    await p.flow({ name: 'gone', when: { of: ['paddy'], silent: true }, steps: [{ notify: { text: '{{device}} is not heard' } }] });
    const up = (dev, level_cm, battery = 'ok') => post(key, { end_device_ids: { device_id: dev, dev_eui: '70B3D57ED0000000' }, received_at: 'x', uplink_message: { f_port: 1, decoded_payload: { level_cm, battery }, rx_metadata: [{ rssi: -97 }] } });
    for (const level of [6, 5, 2.5, 2, 2]) { await up('paddy-3', level); await up('paddy-4', 7); await p.skip(10); }
    assert.deepEqual((await read(p, await set(g3.id), 'level')).points.map((x) => x[1]), [6, 5, 2.5, 2, 2]); assert.deepEqual((await read(p, await set(g4.id), 'level')).points.map((x) => x[1]), [7, 7, 7, 7, 7]);
    assert.deepEqual(await p.told(), ['paddy-3 is down to 2 cm']); assert.equal((await p.get(`devices/${g3.id}`)).state.battery, 'ok');
    await up('paddy-9', 1); await up('paddy-3', 'broken'); assert.ok(await until(async () => (await p.trace(f)).length === 12));
    assert.match(JSON.stringify(await p.trace(f)), /no such device to keep it as: paddy-9/, 'one that is not known is not made up'); assert.equal((await read(p, await set(g3.id), 'level')).points.length, 5, 'and what is not a number is not kept');
    for (let i = 0; i < 20; i++) { await up('paddy-4', 7); await p.skip(10); }
    assert.ok((await p.told()).includes('paddy-3 is not heard'), 'the gauge behind the service is missed like a device of one\'s own'); assert.ok(!(await p.told()).includes('paddy-4 is not heard'));
  });
  it('outside air: every hour the weather is fetched and kept as values, next to one\'s own', async () => {
    const p = await open(), outside = await p.device('outside', [], { silence: 3 * 3600 }), set = (await p.get(`devices/${outside.id}`)).dataset;
    await p.at('09:10'); // by the clock, not by the time this test happens to run: 185 minutes from five to the hour would hold four full hours, not three
    const f = await p.flow({ name: 'weather', when: { every: '1h' }, steps: [{ call: { url: 'https://works.example/weather?here', method: 'GET', keep: { temp: 'current.temperature_2m', sky: 'current.sky' } } }, { keep: { as: outside.id, values: { temp: 'answer.temp' }, state: { sky: 'answer.sky' } } }] });
    await p.skip(3 * 60 + 5);
    assert.ok(await until(async () => (await read(p, set, 'temp')).points.length === 3), JSON.stringify(await p.trace(f))); const temps = (await read(p, set, 'temp')).points.map((x) => x[1]);
    assert.deepEqual(temps.map((t, i) => Number((t - temps[0]).toFixed(1))), [0, 1, 2], 'one value an hour'); assert.equal((await p.get(`devices/${outside.id}`)).state.sky, 'clear');
  });
  // ---- a number worked out from other numbers (a Step that was missing: "calc") ----
  it('greenhouse: how dry the air is, worked out from temperature and humidity every ten minutes, is kept as a value of its own and sets the mist going', async () => {
    const p = await open(), house = await p.device('house'), air = await p.device('house air (worked out)', [], { silence: 3 * 3600 }), mist = await p.joined('mist', ['mist']), set = (await p.get(`devices/${air.id}`)).dataset;
    const f = await p.flow({ name: 'how dry', when: { every: '10m' }, steps: [
      { read: { of: house.id, point: 'temp', over: '10m', as: 't' } }, { read: { of: house.id, point: 'humid', over: '10m', as: 'h' } },
      { calc: { as: 'vpd', is: '0.6108 * exp(17.27 * answer.t / (answer.t + 237.3)) * (1 - answer.h / 100)' } },
      { check: { answer: 'vpd', above: -1 } }, // nothing was read: nothing is kept
      { keep: { as: air.id, values: { vpd: 'answer.vpd' } } }] });
    const m = await p.flow({ name: 'mist', when: { of: air.id, point: 'vpd', above: 1.5, back: 0.5 }, steps: [{ desired: { to: ['mist'], set: { mist: 'on' } } }], after: [{ desired: { to: ['mist'], set: { mist: 'off' } } }] });
    await p.skip(11); // the house has said nothing yet
    for (const [temp, humid] of [[20, 80], [26, 60], [30, 50], [30, 48], [22, 75]]) { await post(house.key, { now: { temp, humid } }); await p.skip(10); if (temp === 30 && humid === 48) assert.ok(await isSet(mist, 'mist', 'on'), JSON.stringify(await p.trace(f))); }
    const kept = (await read(p, set, 'vpd')).points.map((x) => Number(x[1].toFixed(2)));
    assert.deepEqual(kept, [0.47, 1.34, 2.12, 2.21, 0.66], 'the same as worked out by hand'); assert.ok(await isSet(mist, 'mist', 'off'), JSON.stringify(await p.trace(m)));
    const runs = await p.trace(f); assert.equal(runs.at(-1).status, 'stopped'); assert.ok(runs.at(-1).trace.some((t) => /vpd is nothing: a part of it was not there/.test(t)), JSON.stringify(runs.at(-1)));
  });
  it('workshop: how many are still to make today is told (a difference); a sum that is not a sum is refused when it is written', async () => {
    const p = await open(), line = await p.device('line');
    await p.at('08:00'); for (const made of [40, 55, 30]) { await post(line.key, { now: { made } }); await p.skip(60); }
    const steps = (is) => [{ read: { of: line.id, point: 'made', over: 'today', how: 'sum', as: 'made' } }, { calc: { as: 'left', is } }, { calc: { as: 'share', is: 'round(answer.made / data.goal * 100)' } }, { notify: { text: '{{answer.made}} made, {{answer.left}} to go ({{answer.share}} % of {{data.goal}})' } }];
    const f = await p.flow({ name: 'to go', when: { hand: true }, steps: steps('max(data.goal - answer.made, 0)') });
    await p.put(`flows/${f}/start`, { data: { goal: 200 } }); assert.ok(await until(async () => (await p.told()).length === 1)); assert.deepEqual(await p.told(), ['125 made, 75 to go (63 % of 200)']);
    await p.put(`flows/${f}/start`, { data: { goal: 100 } }); assert.ok(await until(async () => (await p.told()).length === 2)); assert.equal((await p.told()).at(-1), '125 made, 0 to go (125 % of 100)');
    await p.put(`flows/${f}/start`, { data: { goal: 0 } }); assert.ok(await until(async () => (await p.told()).length === 3)); assert.equal((await p.told()).at(-1), '125 made, 0 to go (? % of 0)', 'divided by nothing: no number, and the rest goes on');
    for (const [is, why] of [['1 +', /ends too soon/], ['fetch(1)', /no such function/], ['answer.made; 1', /not a sum/], ['(1 + 2', /missing/], ['process.exit', /not a sum/], ['1 2', /left over/], ['9'.repeat(201), /short/]]) {
      const r = await p.ask('POST', 'flows', { name: 'x', when: { hand: true }, steps: steps(is) }); assert.equal(r.status, 400, is); assert.match(r.body.error, why, is);
    }
    const odd = await p.ask('POST', 'flows', { name: 'x', when: { hand: true }, steps: [], otherwise: [] }); assert.equal(odd.status, 400); assert.match(odd.body.error, /no such part: otherwise/);
    for (const [def, why] of [[{ when: { hand: true, often: 1 }, steps: [] }, /when: no such part: often/], [{ when: { hand: true }, steps: [{ notify: { text: 'x', title: 'y' } }] }, /notify: no such part: title/], [{ when: { hand: true }, steps: [{ branch: { if: { answer: 'left', over: 3 }, then: [] } }] }, /branch: if: no such part: over/], [{ when: { hand: true }, steps: [{ wait: { limit: '1m', until: { of: 'this', event: 'press', within: 1 } } }] }, /wait: until: no such part: within/]]) {
      const r = await p.ask('POST', 'flows', { name: 'x', ...def }); assert.equal(r.status, 400, JSON.stringify(def)); assert.match(r.body.error, why);
    }
  });
  it('orchard: warmth adds up from day to day (each night the day\'s share is added to the sum so far); when it is enough, it is told; a day without values adds nothing', async () => {
    const p = await open(), tree = await p.device('orchard'), sum = await p.device('orchard (worked out)', [], { silence: 7 * 86400 }), set = (await p.get(`devices/${sum.id}`)).dataset;
    const f = await p.flow({ name: 'warmth', when: { at: '00:05' }, steps: [
      { read: { of: tree.id, point: 'temp', over: '1d', how: 'max', as: 'hi' } }, { read: { of: tree.id, point: 'temp', over: '1d', how: 'min', as: 'lo' } }, { read: { of: sum.id, point: 'warmth', over: '7d', how: 'last', as: 'was' } },
      { calc: { as: 'total', is: 'or(answer.was, 0) + max((answer.hi + answer.lo) / 2 - 10, 0)' } }, { check: { answer: 'total', above: -1 } },
      { keep: { as: sum.id, values: { warmth: 'answer.total' } } }] });
    await p.flow({ name: 'ripe', when: { of: sum.id, point: 'warmth', above: 30 }, steps: [{ notify: { text: 'warm enough: {{value}}' } }] });
    const kept = async () => { const r = await read(p, set, 'warmth', { from: (await p.time()) - 10 * 86400 }); return r.points?.map((x) => x[1]) ?? r.hours.map((h) => h.mean); }; // more than three days: told by the hour
    const day = async (lo, hi, so) => { await p.at('06:00'); if (lo !== null) await post(tree.key, { now: { temp: lo } }); await p.at('14:00'); if (hi !== null) await post(tree.key, { now: { temp: hi } }); await p.at('00:06'); assert.ok(await until(async () => JSON.stringify(await kept()) === JSON.stringify(so)), `${JSON.stringify(await kept())} ${JSON.stringify((await p.trace(f))[0])}`); };
    await day(12, 24, [8]); await day(14, 26, [8, 18]); assert.deepEqual(await p.told(), []);
    await day(null, null, [8, 18]); assert.equal((await p.trace(f))[0].status, 'stopped', 'nothing came that day: the sum stays');
    await day(4, 12, [8, 18, 18]); await day(16, 30, [8, 18, 18, 31]); assert.deepEqual(await p.told(), ['warm enough: 31']);
  });
  it('small things are told once, in the morning: notices that wait for 07:00 are in the list at once, and go to the phones as one; an urgent one goes at once', async () => {
    const p = await open(), d = await p.device('bin'), pushes = async () => (await inside('home', 'what', p.ns)).filter((m) => m.title).map((m) => [m.title, m.text]);
    const f = await p.flow({ name: 'small', when: { of: d.id, event: 'note' }, steps: [{ notify: { text: '{{device}}: {{data.what}}', later: '07:00' } }] }); await p.flow({ name: 'urgent', when: { of: d.id, event: 'fire' }, steps: [{ notify: { text: 'fire' } }] });
    await p.at('20:00'); for (const what of ['a', 'b', 'c']) await post(d.key, { events: [{ type: 'note', data: { what } }] }); await post(d.key, { events: [{ type: 'fire' }] });
    assert.ok(await until(async () => (await p.told()).length === 4)); assert.deepEqual(await p.told(), ['bin: a', 'bin: b', 'bin: c', 'fire']); assert.ok(await until(async () => (await pushes()).length === 1)); assert.deepEqual(await pushes(), [['urgent', 'fire']]);
    assert.match((await p.trace(f))[0].trace[0], /told: it goes to the phones at 07:00/);
    await p.nap(); await p.at('06:59'); assert.equal((await pushes()).length, 1); await p.at('07:01');
    assert.ok(await until(async () => (await pushes()).length === 2)); assert.deepEqual((await pushes())[1], ['HubShip', '(3) bin: a / bin: b / bin: c']);
    assert.ok(await until(async () => (await p.get('notices')).notices.every((n) => n.pushed && !n.pushed.later)));
    await p.at('12:00'); await post(d.key, { events: [{ type: 'note', data: { what: 'd' } }] }); await p.at('07:01'); assert.ok(await until(async () => (await pushes()).length === 3)); assert.deepEqual((await pushes())[2], ['HubShip', 'bin: d']);
    await p.at('07:01'); assert.equal((await pushes()).length, 3, 'nothing waits: nothing goes');
    assert.equal((await p.ask('POST', 'flows', { name: 'x', when: { hand: true }, steps: [{ notify: { text: 'x', later: 'morning' } }] })).status, 400);
  });
  it('meter: a number of more than seven digits is kept whole; what it rose by is right; rows from before are read as ever', async () => {
    const p = await open(), m = await p.device('meter'), t = await p.device('thermo'), set = async (d) => (await p.get(`devices/${d.id}`)).dataset, size = async (d, name) => (await inside(p.ns, 'raw', `SELECT sum(length(pts)) AS b, sum(n) AS n FROM hours WHERE dataset = '${await set(d)}' AND name = '${name}'`))[0];
    await p.at('09:05'); await each10(p, m, 'kwh', [12345678.9, 12345679.2, 12345680.1]); await each10(p, t, 'temp', [21.5, 21.299999999999997, Math.fround(19.7)]); await p.skip(1);
    assert.deepEqual((await read(p, await set(m), 'kwh')).points.map((x) => x[1]), [12345678.9, 12345679.2, 12345680.1]); assert.deepEqual((await read(p, await set(t), 'temp')).points.map((x) => x[1]), [21.5, 21.3, 19.7]);
    assert.deepEqual([await size(m, 'kwh'), await size(t, 'temp')], [{ b: 31, n: 3 }, { b: 18, n: 3 }], 'ten bytes each and one more; six each, as before');
    const f = await p.flow({ name: 'rose', when: { hand: true }, steps: [{ read: { of: m.id, point: 'kwh', over: '2h', how: 'rise', as: 'r' } }, { notify: { text: '{{answer.r}} kWh' } }] }); await p.put(`flows/${f}/start`); assert.ok(await until(async () => (await p.told()).length === 1)); assert.deepEqual(await p.told(), ['1.2 kWh']);
    const g = await p.flow({ name: 'less', when: { hand: true }, steps: [{ calc: { as: 'd', is: 'data.b - data.a' } }, { notify: { text: 'less {{answer.d}}' } }] }); await p.put(`flows/${g}/start`, { data: { a: 12345679.2, b: 12345680.1 } }); assert.ok(await until(async () => (await p.told()).at(-1) === 'less 0.9'), (await p.told()).join());
    await post(t.key, { now: { temp: 1234567.89 } }); await p.skip(1); assert.deepEqual((await read(p, await set(t), 'temp')).points.map((x) => x[1]), [21.5, 21.3, 19.7, 1234567.89], 'an hour kept short becomes a long one');
    const out = await inside(p.ns, 'out'), q = await open(); await inside(q.ns, 'into', out); const same = (await q.get('datasets')).datasets.find((s) => s.name === 'meter').id; assert.deepEqual((await read(q, same, 'kwh')).points.map((x) => x[1]), [12345678.9, 12345679.2, 12345680.1], 'through the way out and in again');
  });
  // ---- a person is asked, and the answer decides (a Step that was missing: "ask") ----
  it('heating: people are asked before it is turned on; yes turns it on, no and silence leave it; a big move waits for two; a program cannot answer', async () => {
    const p = await open(), room = await p.device('room'), heater = await p.joined('heater', ['heater']), kai = { id: 'pKai000000000', kind: 'person' }, app = { id: 'a1', kind: 'app' };
    const f = await p.flow({ name: 'cold', when: { of: room.id, point: 'temp', below: 10, back: 2 }, steps: [{ ask: { text: 'It is {{value}} degrees. Turn the heating on?', limit: '30m', as: 'heat' } }, { check: { answer: 'heat', is: true } }, { desired: { to: ['heater'], set: { heat: 'on' } } }] });
    const asked = async () => (await p.get('flows/asked')).asked, cold = async () => { await post(room.key, { now: { temp: 14 } }); await post(room.key, { now: { temp: 8 } }); assert.ok(await until(async () => (await asked()).length === 1)); return (await asked())[0]; };
    // yes
    const one = await cold(); assert.deepEqual([one.flow, one.text, one.needs, one.said], [f, 'It is 8 degrees. Turn the heating on?', 1, []]); assert.deepEqual(await p.told(), ['It is 8 degrees. Turn the heating on?']);
    assert.equal((await p.ask('POST', `flows/${f}/answer`, { run: one.run, yes: true }, { who: app })).status, 403, 'a program does not answer for people'); assert.equal((await p.ask('POST', `flows/${f}/answer`, { run: one.run })).status, 400);
    assert.equal((await p.ask('POST', `flows/${f}/answer`, { run: one.run, yes: true }, { who: kai })).status, 200); assert.ok(await isSet(heater, 'heat', 'on')); assert.deepEqual(await asked(), []);
    assert.equal((await p.ask('POST', `flows/${f}/answer`, { run: one.run, yes: true }, { who: kai })).status, 404, 'answered already');
    assert.ok((await p.trace(f))[0].trace.some((t) => /ask: pKai000000000: yes/.test(t)), JSON.stringify((await p.trace(f))[0]));
    // no
    await p.put('desired', { to: ['heater'], set: { heat: 'off' } }); await p.skip(11); const two = await cold(); await p.put(`flows/${f}/answer`, { run: two.run, yes: false });
    assert.ok(await until(async () => (await p.trace(f))[0].status === 'stopped')); assert.equal(heater.desired.heat, 'off');
    // nobody
    await p.skip(11); await cold(); await p.skip(31); assert.ok(await until(async () => (await asked()).length === 0 && (await p.trace(f))[0].status === 'stopped')); assert.equal(heater.desired.heat, 'off');
    assert.ok((await p.trace(f))[0].trace.some((t) => /nobody decided/.test(t)));
    // two have to say yes
    const gate = await p.joined('gate', ['gate']), g = await p.flow({ name: 'open the gate', when: { hand: true }, steps: [{ ask: { text: 'Open the gate?', limit: '1h', as: 'open', needs: 2 } }, { branch: { if: { answer: 'open', is: true }, then: [{ command: { to: ['gate'], name: 'open' } }], else: [{ notify: { text: 'the gate stays shut' } }] } }] });
    await p.put(`flows/${g}/start`); assert.ok(await until(async () => (await asked()).length === 1)); const q = (await asked())[0];
    await p.put(`flows/${g}/answer`, { run: q.run, yes: true }); await p.put(`flows/${g}/answer`, { run: q.run, yes: true }); assert.deepEqual((await asked())[0].said, ['owner'], 'the same person twice is one'); assert.deepEqual(gate.commands, []);
    await p.nap(); assert.deepEqual((await asked())[0].said, ['owner'], 'kept while the place sleeps');
    assert.equal((await p.ask('POST', `flows/${g}/answer`, { run: q.run, yes: true }, { who: kai })).status, 200); assert.ok(await until(() => gate.commands.length === 1)); assert.equal(gate.commands[0].name, 'open');
    await p.put(`flows/${g}/start`); assert.ok(await until(async () => (await asked()).length === 1)); const q2 = (await asked())[0];
    await p.put(`flows/${g}/answer`, { run: q2.run, yes: true }); assert.equal((await p.ask('POST', `flows/${g}/answer`, { run: q2.run, yes: false }, { who: kai })).status, 200);
    assert.ok(await until(async () => (await p.told()).at(-1) === 'the gate stays shut')); assert.equal(gate.commands.length, 1, 'one no is enough');
    assert.equal(levelOf('POST', `flows/${g}/answer`), 'use'); assert.equal((await p.ask('POST', 'flows', { name: 'x', when: { hand: true }, steps: [{ ask: { text: 'x', limit: '10s', as: 'a' } }] })).status, 400);
  });
  // ---- a Trigger on what a span of time holds ----
  it('rain: more than 20 mm within an hour is told once, with the sum, and when it lets up; a drizzle all day is not', async () => {
    const p = await open(), gauge = await p.device('rain');
    const f = await p.flow({ name: 'heavy rain', when: { of: gauge.id, point: 'rain', over: '1h', how: 'sum', above: 20, calm: '30m' }, steps: [{ notify: { text: '{{value}} mm within the hour' } }], after: [{ notify: { text: 'the rain let up' } }] });
    await each10(p, gauge, 'rain', Array(12).fill(1)); assert.deepEqual(await p.told(), [], 'six an hour is not twenty');
    await each10(p, gauge, 'rain', [6, 8]); assert.deepEqual(await p.told(), []);
    await each10(p, gauge, 'rain', [9]); const told = await p.told(); assert.equal(told.length, 1); assert.match(told[0], /^2[67] mm within the hour$/);
    await each10(p, gauge, 'rain', Array(12).fill(0)); assert.equal((await p.told()).at(-1), 'the rain let up'); assert.equal((await p.told()).length, 2);
    const would = await p.put('flows/try', (await p.get(`flows/${f}`)).flow); assert.equal(would.count, 1, 'and "would it have rung" says the same of the past');
  });
  it('river: a level that rises 30 cm in half an hour is told while it is still far below any line; a slow rise is not', async () => {
    const p = await open(), gauge = await p.device('river');
    await p.flow({ name: 'rising fast', when: { of: gauge.id, point: 'level', over: '30m', how: 'rise', above: 30 }, steps: [{ notify: { text: '{{dataset}} rose {{value}} cm in half an hour' } }] });
    await each10(p, gauge, 'level', [100, 102, 104, 106, 108, 110, 125]); assert.deepEqual(await p.told(), []);
    await each10(p, gauge, 'level', [150]); assert.deepEqual(await p.told(), ['river rose 40 cm in half an hour']);
  });
  it('a sensor that is stuck: the same number for an hour is told; the first two values of a new device are not', async () => {
    const p = await open(), probe = await p.device('probe');
    await p.flow({ name: 'stuck', when: { of: probe.id, point: 'temp', over: '1h', how: 'spread', below: 0.05 }, steps: [{ notify: { text: '{{device}} has not moved for an hour' } }] });
    await each10(p, probe, 'temp', [20.3, 20.3]); assert.deepEqual(await p.told(), [], 'two values do not make an hour');
    await each10(p, probe, 'temp', [20.1, 20.4, 20.2, 20.5, 20.3]); assert.deepEqual(await p.told(), []);
    await each10(p, probe, 'temp', Array(8).fill(20.3)); assert.deepEqual(await p.told(), ['probe has not moved for an hour']);
  });
  it('shop: the hundredth guest of the day is told; the next morning the count begins again', async () => {
    const p = await open(), gate = await p.device('gate');
    await p.flow({ name: 'a good day', when: { of: gate.id, point: 'guests', over: 'today', how: 'sum', above: 100 }, steps: [{ notify: { text: '{{value}} guests today' } }] });
    await p.at('10:00'); for (const n of [30, 30, 30]) { await post(gate.key, { now: { guests: n } }); await p.skip(60); }
    assert.deepEqual(await p.told(), []); await post(gate.key, { now: { guests: 30 } }); assert.deepEqual(await p.told(), ['120 guests today']);
    await p.at('10:00'); for (const n of [30, 30, 30]) { await post(gate.key, { now: { guests: n } }); await p.skip(60); }
    assert.equal((await p.told()).length, 1, 'ninety on the next day is ninety'); await post(gate.key, { now: { guests: 15 } }); assert.deepEqual((await p.told()).slice(1), ['105 guests today']);
  });

  // ---- the sun ----
  it('home: the lamp goes on half an hour before sunset, by where the place says it lies; without that, such a Workflow is not taken', async () => {
    const p = await open(), lamp = await p.joined('porch', ['light']), def = { name: 'dusk', when: { at: 'sunset', before: '30m' }, steps: [{ desired: { to: ['light'], set: { power: 'on' } } }] };
    assert.equal((await p.ask('POST', 'flows', def)).status, 400);
    await p.put('settings', { where: [35.6812, 139.7671] }); assert.deepEqual((await p.get('')).where, [35.68, 139.77], 'kept to a kilometre or so');
    const f = await p.flow(def), now = await p.time(), next = (await p.get(`flows/${f}`)).next, clock = new Date((next + 9 * 3600) * 1000).toISOString().slice(11, 16);
    assert.equal(next, nextTime(def.when, 'Asia/Tokyo', now, [35.68, 139.77])); assert.ok(clock >= '15:55' && clock <= '18:35', `in Tokyo the sun sets between 16:27 and 19:01: ${clock}`);
    await p.skip((next - now) / 60 - 2); assert.equal(lamp.desired?.power, undefined); await p.skip(3); assert.ok(await isSet(lamp, 'power', 'on'));
    const after = (await p.get(`flows/${f}`)).next; assert.ok(after - next > 86400 - 120 && after - next < 86400 + 120, 'and the next one is tomorrow, a little earlier or later');
  });

  // ---- by hand, and what started it ----
  it('home: one button on the screen sets a whole room; what is given with it says which way', async () => {
    const p = await open(), lamp = await p.joined('lamp', ['living', 'light']), blind = await p.joined('blind', ['living', 'blind']);
    const f = await p.flow({ name: 'living room', when: { hand: true }, steps: [{ branch: { if: { data: 'scene', is: 'film' }, then: [{ desired: { to: ['living', 'light'], set: { level: 20 } } }, { desired: { to: ['living', 'blind'], set: { open: 0 } } }], else: [{ desired: { to: ['living', 'light'], set: { level: 100 } } }, { desired: { to: ['living', 'blind'], set: { open: 100 } } }] } }] });
    await p.put(`flows/${f}/start`, { data: { scene: 'film' } }); assert.ok(await isSet(lamp, 'level', 20)); assert.ok(await isSet(blind, 'open', 0));
    await p.put(`flows/${f}/start`); assert.ok(await isSet(lamp, 'level', 100)); assert.ok(await isSet(blind, 'open', 100));
    assert.equal(levelOf('POST', `flows/${f}/start`), 'use', 'whoever may use what is here may start it'); assert.equal(levelOf('POST', `flows/${f}/enable`), 'edit');
    assert.equal((await p.log('workflow started')).length, 2, 'and who started it is kept');
    const other = await p.flow({ name: 'by the clock', when: { every: '1h' }, steps: [{ notify: { text: 'x' } }] }); assert.equal((await p.ask('POST', `flows/${other}/start`, {})).status, 409);
  });
  it('one button, two meanings: a long press is told from a short one by what the Event carried; a word from a chat picks what is done', async () => {
    const p = await open(), button = await p.joined('button'), lamp = await p.joined('lamp', ['light']), air = await p.joined('aircon', ['air']);
    await p.flow({ name: 'button', when: { of: button.id, event: 'press' }, steps: [{ branch: { if: { data: 'long', is: true }, then: [{ desired: { to: 'all', set: { power: 'off' } } }], else: [{ desired: { to: ['light'], set: { power: 'on' } } }] } }] });
    await button.say({ events: [{ type: 'press', id: 1 }] }); assert.ok(await isSet(lamp, 'power', 'on'));
    await button.say({ events: [{ type: 'press', id: 2, data: { long: true } }] }); assert.ok(await isSet(lamp, 'power', 'off')); assert.ok(await isSet(air, 'power', 'off'));
    const f = await p.flow({ name: 'from the chat', when: { hook: true, take: { word: 'text' } }, steps: [{ check: { data: 'word', is: 'cool' } }, { desired: { to: ['air'], set: { power: 'on', mode: 'cool' } } }] }), { key } = await p.put(`flows/${f}/key`);
    await post(key, { text: 'hello', user: 'someone' }); await post(key, { text: 'cool', user: 'someone' });
    assert.ok(await isSet(air, 'mode', 'cool')); assert.ok(await until(async () => (await p.trace(f)).length === 2));
    assert.deepEqual((await p.trace(f)).map((r) => r.status).sort(), ['complete', 'stopped']);
  });

  // ---- what a span of time held, in a text and in what goes out ----
  it('every morning: yesterday\'s rain and mean temperature are told, and go to a table somewhere else; a dry day is not sent', async () => {
    const p = await open(), station = await p.device('station');
    await p.at('09:00'); for (const [rain, temp] of [[0, 10], [2.5, 12], [1.5, 14]]) { await post(station.key, { now: { rain, temp } }); await p.skip(180); }
    const f = await p.flow({ name: 'morning', when: { at: '07:00' }, steps: [
      { read: { of: station.id, point: 'rain', over: '1d', how: 'sum', as: 'rain' } }, { read: { of: station.id, point: 'temp', over: '1d', as: 'temp' } }, { read: { of: station.id, point: 'wind', over: '1d', as: 'wind' } },
      { notify: { text: 'the last day: {{answer.rain}} mm, {{answer.temp}} degrees, wind {{answer.wind}}' } },
      { check: { answer: 'rain', above: 0 } },
      { call: { url: 'https://works.example/rows', body: { rain: '{{answer.rain}}', temp: '{{answer.temp}}' } } }] });
    await p.at('07:01'); assert.ok(await until(async () => (await p.trace(f))[0]?.status === 'complete'));
    assert.deepEqual(await p.told(), ['the last day: 4 mm, 12 degrees, wind ?']);
    assert.deepEqual((await inside('home', 'what', f)).map((c) => c.body), [{ rain: '4', temp: '12' }]);
    await p.at('09:00'); await post(station.key, { now: { rain: 0, temp: 9 } }); await p.at('07:01');
    assert.ok(await until(async () => (await p.trace(f)).length === 2 && (await p.trace(f))[0].status === 'stopped')); assert.equal((await p.told()).at(-1), 'the last day: 0 mm, 9 degrees, wind ?');
    assert.equal((await inside('home', 'what', f)).length, 1);
  });

  // ---- taking values away again ----
  it('a wrong value: one wild number is taken away again, and the day\'s highest is right again; who did it is kept', async () => {
    const p = await open(), probe = await p.device('probe'), set = (await p.get(`devices/${probe.id}`)).dataset;
    await p.at('10:02'); await each10(p, probe, 'temp', [20, 21]); const from = await p.time(); await each10(p, probe, 'temp', [999]); const to = await p.time(); await each10(p, probe, 'temp', [22, 23]);
    const day = async () => (await read(p, set, 'temp', { by: 'day', east: 9 * 3600 })).hours[0];
    assert.equal((await day()).hi, 999);
    assert.deepEqual(await p.put(`datasets/${set}/forget`, { name: 'temp', from: from - 1, to: to - 1 }), { gone: 1 });
    assert.deepEqual((await read(p, set, 'temp')).points.map((x) => x[1]), [20, 21, 22, 23]); const d = await day(); assert.deepEqual([d.n, d.lo, d.hi, d.mean], [4, 20, 23, 21.5]);
    const [e] = await p.log('values removed'); assert.equal(e.by, 'owner'); assert.equal(e.data.gone, 1);
    assert.deepEqual(await p.put(`datasets/${set}/forget`, { name: 'temp', from: 0, to: to + 86400 }), { gone: 4 }); assert.deepEqual((await p.get('datasets')).datasets.find((x) => x.id === set).names, {});
  });

  // ---- a picture from a device ----
  it('door: a picture the device took is handed in as it is; its State names the newest, a Workflow tells, another device can take it, and only the last ten stay', async () => {
    const p = await open(), cam = await p.device('door'), panel = await p.device('panel');
    await p.flow({ name: 'someone is there', when: { of: cam.id, event: 'file' }, steps: [{ notify: { text: '{{device}} took a picture ({{data.size}} bytes)' } }] });
    const shot = (n, size = 2000, name = 'visitor') => fetch(`${base}/${cam.key}/file?name=${name}`, { method: 'POST', body: new Uint8Array(size).fill(n) });
    const first = await (await shot(1)).json(); assert.match(first.file, /^x[0-9a-f]{32}$/);
    assert.equal((await p.get(`devices/${cam.id}`)).state.visitor, first.file); assert.deepEqual(await p.told(), ['door took a picture (2000 bytes)']);
    const back = new Uint8Array(await (await fetch(`${base}/${panel.key}/${first.file}`)).arrayBuffer()); assert.equal(back.length, 2000); assert.ok(back.every((b) => b === 1), 'a screen in the house takes it like any file');
    for (let n = 2; n <= 12; n++) assert.equal((await shot(n)).status, 200);
    const files = (await p.get('files')).files.filter((f) => f.src === cam.id); assert.equal(files.length, 10); assert.ok(!files.some((f) => f.id === first.file), 'the oldest went');
    assert.equal((await p.get(`devices/${cam.id}`)).state.visitor, files.at(-1).id);
    assert.equal((await shot(1, 300_001)).status, 404, 'too large is not taken'); assert.equal((await shot(1, 10, 'Bad%20Name')).status, 404);
    const out = await inside(p.ns, 'out'), q = await open(); await inside(q.ns, 'into', out);
    assert.deepEqual((await q.get('files')).files.map((f) => [f.id, f.name, f.src]), files.map((f) => [f.id, 'visitor', cam.id]), 'and they go along when the place is taken out and put back');
  });
  it('a Workflow that was changed for the worse is put back as it was, one step; doing it again undoes that', async () => {
    const p = await open(), d = await p.device('gate'), was = { name: 'gate', when: { of: d.id, event: 'open' }, steps: [{ notify: { text: 'the gate opened' } }] }, now = { ...was, steps: [{ notify: { text: 'WRONG' } }] };
    const f = await p.flow(was); assert.equal((await p.get(`flows/${f}`)).before, undefined); assert.equal((await p.ask('POST', `flows/${f}/back`, {})).status, 409, 'nothing before the first');
    await p.put(`flows/${f}/enable`, { on: false }); await p.put(`flows/${f}/enable`, { on: true }); assert.equal((await p.get(`flows/${f}`)).before, undefined, 'switching it off and on is no change');
    await p.put(`flows/${f}`, now); assert.deepEqual((await p.get(`flows/${f}`)).before, was);
    await post(d.key, { boot: 1, events: [{ type: 'open', id: 1 }] }); assert.ok(await until(async () => (await p.told()).includes('WRONG')));
    await p.put(`flows/${f}/back`); assert.deepEqual([(await p.get(`flows/${f}`)).flow, (await p.get(`flows/${f}`)).before], [was, now]);
    await post(d.key, { boot: 1, events: [{ type: 'open', id: 2 }] }); assert.ok(await until(async () => (await p.told()).includes('the gate opened')));
    await p.put(`flows/${f}/back`); assert.deepEqual((await p.get(`flows/${f}`)).flow, now, 'back again: forth');
    assert.deepEqual((await p.log('workflow changed')).map((e) => e.data.back ?? false), [true, true, false], 'who put it back, and when, is kept as any change is');
    assert.equal(levelOf('POST', `flows/${f}/back`), 'edit');
    // What the old settings name may be gone by now: then they are not taken, and what is there stays.
    const lamp = await p.device('lamp'), g = await p.flow({ name: 'lamp', when: { hand: true }, steps: [{ desired: { to: lamp.id, set: { on: true } } }] });
    await p.put(`flows/${g}`, { name: 'lamp', when: { hand: true }, steps: [{ notify: { text: 'no lamp any more' } }] }); await p.put(`devices/${lamp.id}/remove`);
    assert.deepEqual((await p.ask('POST', `flows/${g}/back`, {})).body, { error: 'it names a device or a Dataset that is not here' });
    const out = await inside(p.ns, 'out'), q = await open(); await inside(q.ns, 'into', out); assert.deepEqual((await q.get(`flows/${f}`)).before, was, 'it goes along when the place is taken out and put back');
  });
  it('something the whole place should know ("we are away"): a device that stands for the place holds it, with what is there already', async () => {
    // No new part: a device that no thing stands behind is added, a Workflow started by hand keeps what it is given as
    // that device's State, and other Workflows ask that State. How far this goes is what the scene is for.
    const p = await open(), house = await p.device('house', [], { silence: 7 * 86400 }), door = await p.device('door', ['door'], { silence: 7 * 86400 });
    const mode = await p.flow({ name: 'mode', when: { hand: true }, steps: [{ keep: { as: house.id, state: { mode: 'data.mode' } } }] });
    await p.flow({ name: 'door while away', when: { of: ['door'], state: 'door', is: 'open' }, steps: [{ check: { of: house.id, state: 'mode', is: 'away' } }, { notify: { text: '{{device}} opened while nobody is home' } }] });
    await p.put(`flows/${mode}/start`, { data: { mode: 'home' } }); assert.ok(await until(async () => (await p.get(`devices/${house.id}`)).state?.mode === 'home'));
    await post(door.key, { state: { door: 'open' } }); await post(door.key, { state: { door: 'closed' } }); await p.skip(1); assert.deepEqual(await p.told(), []);
    await p.put(`flows/${mode}/start`, { data: { mode: 'away' } }); assert.ok(await until(async () => (await p.get(`devices/${house.id}`)).state?.mode === 'away'));
    await post(door.key, { state: { door: 'open' } }); assert.ok(await until(async () => (await p.told()).includes('door opened while nobody is home')), JSON.stringify(await p.told()));
    // A Workflow can also begin when it changes, as with any State.
    await p.flow({ name: 'back home', when: { of: house.id, state: 'mode', is: 'home' }, steps: [{ notify: { text: 'welcome back' } }] });
    await p.put(`flows/${mode}/start`, { data: { mode: 'home' } }); assert.ok(await until(async () => (await p.told()).includes('welcome back')));
    // Where it does not reach: the value cannot be written into the settings (it has to come with the start: what is
    // kept is named by where it is found), and the stand-in counts as a device (in the list, in "all", as one that
    // has never spoken).
    assert.equal((await p.ask('POST', 'flows', { name: 'x', when: { hand: true }, steps: [{ keep: { as: house.id, state: { mode: 'away' } } }] })).status, 400);
    assert.equal((await p.get('devices')).devices.length, 2);
  });
  it('rows: a value put into an hour that is there already is counted as one row written, not two', async () => {
    // Check 30: INSERT OR REPLACE is counted as two rows where the key is not a whole number, an UPDATE as one. The
    // hours of values and the place's own notes are now written the second way; the tables are as they were.
    const p = await open(), one = await p.device('one name'), two = await p.device('two names'); await p.at('10:02');
    await post(one.key, { now: { temp: 1 } }); await post(two.key, { now: { temp: 1, hum: 50 } });
    const cost = async (d, now) => { await p.skip(1); const before = await p.rows(); await post(d.key, { now }); return await p.rows() - before; };
    assert.deepEqual([await cost(one, { temp: 2 }), await cost(one, { temp: 3 })], [2, 2], 'the hour, and the device (it was 3)');
    assert.deepEqual([await cost(two, { temp: 2, hum: 51 }), await cost(two, { temp: 3, hum: 52 })], [3, 3], 'two hours, and the device (it was 5)');
    const set = (await p.get(`devices/${one.id}`)).dataset; assert.deepEqual((await read(p, set, 'temp')).points.map((x) => x[1]), [1, 2, 3], 'and what is read is what it was');
  });
  it('a program that reads once a minute finds the place asleep each time, and is still in what today has used', async () => {
    // Check 35: of 75 requests, three were in the day's count: the rest was in memory only, and went with every sleep.
    const p = await open(); await p.at('10:00'); await p.device('lamp'); const reader = await p.put('apps', { name: 'reader' }), used = async () => (await inside(p.ns, 'day')).used.today;
    await p.crash(); const before = await used(); for (let i = 0; i < 20; i++) { await p.skip(1.1); await p.crash(); assert.equal((await fetch(`${base}/${reader.key}/devices`)).status, 200); } await p.crash();
    const now = await used(); assert.ok(now.workerRequests - before.workerRequests >= 20, `${before.workerRequests} before, ${now.workerRequests} after`); assert.ok(now.objectRequests - before.objectRequests >= 20);
    await p.skip(1440); assert.equal((await fetch(`${base}/${reader.key}/devices`)).status, 200); await p.crash(); assert.ok((await inside(p.ns, 'day')).used.yesterday.workerRequests >= 20, 'and the next day it is in what yesterday used');
  });
  it('rows in an hour, by how many are connected: two values a minute each', async () => {
    for (const n of [1, 10]) {
      const p = await open(), all = []; for (let i = 0; i < n; i++) all.push(await p.joined(`d${i}`)); await p.at('10:01'); const hours = [];
      for (let h = 0; h < 4; h++) { const before = await p.rows(); let own = 0; for (let i = 0; i < 12; i++) { for (const d of all) await d.say({ now: { temp: 20 + Math.random(), hum: 50 } }); own += await inside(p.ns, 'quiet', 300).then((q) => q.rows - q.wrote); } hours.push(Math.round(((await p.rows() - before + own) / n) * 10) / 10); }
      console.log(`      ${n} connected: rows for each device, hour by hour: ${hours.join(', ')}`); const said = (await inside(p.ns, 'day')).rowsWritten / n / 24; assert.ok(Math.abs(said - hours.at(-1)) <= 1.5, `${said} expected, ${hours.at(-1)} written, an hour`);
    }
  });
  it('rows: a program that only reads does not write a row at every request; a small allowance is still counted one by one', async () => {
    // Every request with an app's key wrote a row, so reading used up the rows of the day. Now the count is written at
    // every 50th part of the allowance, when a minute has gone by, and when the allowance is reached.
    const p = await open(); await p.device('lamp'); const reader = await p.put('apps', { name: 'reader' }), button = await p.put('apps', { name: 'button', perDay: 3 });
    const ask = (k) => fetch(`${base}/${k}/devices`).then((r) => r.status), used = async (id) => (await p.get('apps')).apps.find((a) => a.id === id).usedToday;
    assert.equal(await ask(reader.key), 200); const before = await p.rows();
    for (let i = 0; i < 100; i++) assert.equal(await ask(reader.key), 200);
    const cost = await p.rows() - before; console.log(`      100 requests that read: ${cost} rows written (it was 100 and more)`);
    assert.ok(cost <= 12, `few rows: ${cost}`); assert.equal(await used(reader.id), 101, 'while it is awake, every request is counted');
    await p.skip(2); const quiet = await p.rows(); assert.equal(await ask(reader.key), 200); assert.ok(await p.rows() - quiet >= 1, 'after a minute the count is written, whatever it is');
    assert.deepEqual([await ask(button.key), await ask(button.key), await ask(button.key), await ask(button.key)], [200, 200, 200, 429], 'three a day is three');
  });
  it('a value is shown with a label and a unit; the name stays what the device says', async () => {
    const p = await open(), d = await p.device('north shelf'), set = (await p.get(`devices/${d.id}`)).dataset; await post(d.key, { now: { temp: 21.5, hum: 40 } });
    for (const bad of [{ temp: 'degrees' }, { temp: { label: 'T', colour: 'red' } }, { temp: { unit: 'x'.repeat(13) } }, { 'not a name': { unit: 'm' } }, ['temp']]) assert.equal((await p.ask('POST', `datasets/${set}`, { shown: bad })).status, 400, JSON.stringify(bad));
    await p.put(`datasets/${set}`, { shown: { temp: { label: '温度', unit: '℃' }, hum: { unit: '%' } } });
    const one = async () => (await p.get('datasets')).datasets.find((x) => x.id === set);
    assert.deepEqual((await one()).shown, { temp: { label: '温度', unit: '℃' }, hum: { unit: '%' } }); assert.equal((await one()).names.temp.v, 21.5, 'what is kept, and how it is asked for, is as before');
    await p.put(`datasets/${set}`, { name: 'shelf' }); assert.deepEqual(Object.keys((await one()).shown), ['temp', 'hum'], 'another change leaves it');
    await p.put(`datasets/${set}`, { shown: { hum: null } }); assert.deepEqual((await one()).shown, { temp: { label: '温度', unit: '℃' } }); await p.put(`datasets/${set}`, { shown: { temp: null } }); assert.equal((await one()).shown, undefined);
    assert.equal(levelOf('POST', `datasets/${set}`), 'edit');
    await p.put(`datasets/${set}`, { shown: { temp: { unit: '℃' } } }); const out = await inside(p.ns, 'out'), q = await open(); await inside(q.ns, 'into', out); assert.deepEqual((await q.get('datasets')).datasets.find((x) => x.id === set).shown, { temp: { unit: '℃' } }, 'it goes along');
  });
  it('a place that went back is put right with the others: who had left leaves again, who had come comes again, who is new is named', async () => {
    // Going back itself needs Cloudflare; here the old rows are put back by hand, and the place starts anew from them.
    const a = await open(), b = await open(), names = { [a.ns]: 'A', [b.ns]: 'B' };
    const cart = await a.device('cart'), stays = await a.device('stays'), guest = await b.device('guest', ['g']); await post(guest.key, { state: { on: 1 } });
    const row = (await inside(a.ns, 'raw', 'SELECT * FROM device WHERE id = ?', cart.id))[0];
    const move = async (from, to, id) => { const there = await inside(to.ns, 'arrive', await inside(from.ns, 'packed', id), 'owner', names[from.ns]); await inside(from.ns, 'leftFor', id, to.ns, there, names[to.ns], 'owner'); return there; };
    const cartThere = await move(a, b, cart.id), guestHere = await move(b, a, guest.id), fresh = await a.device('fresh');
    const was = await inside(a.ns, 'standing'); assert.deepEqual(was.here.map((x) => x.name).sort(), ['fresh', 'guest', 'stays']);
    const { r_, ...old } = row; await inside(a.ns, 'raw', 'DELETE FROM moved'); await inside(a.ns, 'raw', `INSERT INTO device (${Object.keys(old).join(', ')}) VALUES (${Object.keys(old).map(() => '?').join(', ')})`, ...Object.values(old));
    await inside(a.ns, 'raw', 'DELETE FROM device WHERE id IN (?, ?)', guestHere, fresh.id); await a.crash();
    assert.deepEqual((await a.get('devices')).devices.map((d) => d.name).sort(), ['cart', 'stays']); assert.equal(await post(guest.key, {}), null, 'as it would be: its address leads nowhere');
    assert.deepEqual(await inside(a.ns, 'rejoin', was, names, 'owner'), { left: ['cart'], came: ['guest'], gone: ['fresh'] });
    assert.deepEqual((await a.get('devices')).devices.map((d) => d.name).sort(), ['guest', 'stays']); assert.deepEqual((await b.get('devices')).devices.map((d) => d.name), ['cart']);
    await post(cart.key, { state: { at: 'B' } }); assert.deepEqual((await b.get(`devices/${cartThere}`)).state, { at: 'B' }, 'what it says goes to where it is');
    await post(guest.key, { state: { on: 2 } }); assert.deepEqual((await a.get(`devices/${guestHere}`)).state, { on: 2 }); assert.ok(await post(stays.key, {})); assert.equal(await post(fresh.key, {}), null);
    assert.deepEqual(await inside(a.ns, 'rejoin', was, names, 'owner'), { left: [], came: [], gone: ['fresh'] }, 'once more changes nothing');
  });
  it('rows: a day in which nothing happens writes next to nothing', async () => {
    const p = await open(), all = []; for (let i = 0; i < 10; i++) { const d = await p.device(`d${i}`, ['x']); all.push(d); await post(d.key, { now: { temp: 20 }, state: { on: true } }); }
    await p.flow({ name: 'gone', when: { of: 'all', silent: true }, steps: [{ notify: { text: '{{device}} is gone' } }] }); await p.flow({ name: 'hot', when: { of: 'all', point: 'temp', above: 30, for: '5m' }, steps: [{ notify: { text: 'hot' } }] });
    await p.put('boards', { name: 'top', point: 'temp', of: 'all', to: all[0].id }); await p.skip(24 * 60); // they fall silent, and are told
    const quiet = await inside(p.ns, 'quiet', 86400); console.log(`      a day without anything: ${quiet.rows} rows, the clock rang ${quiet.rang} times`);
    assert.ok(quiet.rows <= 30, JSON.stringify(quiet));
    await p.flow({ name: 'hourly', when: { every: '1h' }, steps: [{ check: { of: all[0].id, online: true } }, { notify: { text: 'x' } }] });
    const hourly = await inside(p.ns, 'quiet', 86400); console.log(`      with one Workflow every hour that finds nothing to do: ${hourly.rows} rows, the clock rang ${hourly.rang} times`);
    assert.ok(hourly.rang >= 24 && hourly.rows / hourly.rang < 15, JSON.stringify(hourly));
  });
  it('on days of the month: the 1st, the 15th, the last; a 31st waits for a month that has one', async () => {
    const at = (d) => Date.parse(d) / 1000, next = (dates, from) => new Date((nextTime({ at: '09:00', dates }, 'Asia/Tokyo', at(from)) + 9 * 3600) * 1000).toISOString().slice(0, 16);
    assert.equal(next([1, 15], '2027-01-01T00:30:00Z'), '2027-01-15T09:00'); assert.equal(next(['last'], '2027-02-10T00:00:00Z'), '2027-02-28T09:00'); assert.equal(next(['last'], '2028-02-10T00:00:00Z'), '2028-02-29T09:00');
    assert.equal(next([31], '2027-01-31T00:30:00Z'), '2027-03-31T09:00'); assert.equal(next([30], '2027-01-30T00:00:00Z'), '2027-03-30T09:00');
    const p = await open(); for (const bad of [{ at: '09:00', dates: [] }, { at: '09:00', dates: [32] }, { at: '09:00', dates: [1], days: ['mon'] }, { dates: [1] }]) assert.equal((await p.ask('POST', 'flows', { name: 'x', when: bad, steps: [{ notify: { text: 'x' } }] })).status, 400, JSON.stringify(bad));
    await p.flow({ name: 'monthly', when: { at: '09:00', dates: [1, 'last'] }, steps: [{ notify: { text: 'read the meter' } }] }); await p.skip(32 * 24 * 60); assert.ok((await p.told()).length >= 2, 'the last of this month, and the first of the next: at least');
  });
  it('a sensor that was off is put right from a day on; a person writes a value down, also of yesterday; both stand in the log', async () => {
    const p = await open(), d = await p.joined('shelf'), set = (await p.get(`devices/${d.id}`)).dataset;
    await d.say({ now: { temp: 20 } }); await p.skip(120); await d.say({ now: { temp: 21 } }); const t = await p.time();
    await p.skip(30); await d.say({ now: { temp: 22.5 } }); // this one still waits in the connection
    for (const bad of [{}, { name: 'temp', from: 0, to: t }, { name: 'temp', from: 0, to: t, times: 0 }, { name: 'temp', from: 2, to: 1, add: 1 }]) assert.equal((await p.ask('POST', `datasets/${set}/adjust`, bad)).status, 400);
    assert.deepEqual(await p.put(`datasets/${set}/adjust`, { name: 'temp', from: t - 60, to: t + 7200, add: -0.5 }), { changed: 2 });
    assert.deepEqual((await read(p, set, 'temp')).points.map((x) => x[1]), [20, 20.5, 22]); const day = (await read(p, set, 'temp', { by: 'hour' })).hours; assert.deepEqual([Math.min(...day.map((h) => h.lo)), Math.max(...day.map((h) => h.hi))], [20, 22]);
    assert.equal((await p.get('datasets')).datasets.find((x) => x.id === set).names.temp.v, 22, 'the newest, too'); await p.put(`datasets/${set}/adjust`, { name: 'temp', from: t - 60, to: t + 7200, add: 0.5 }); assert.deepEqual((await read(p, set, 'temp')).points.map((x) => x[1]), [20, 21, 22.5], 'and back');
    const f = await p.flow({ name: 'hot', when: { of: 'all', point: 'temp', above: 30 }, steps: [{ notify: { text: 'hot' } }] });
    for (const bad of [{ name: 'temp', value: 'x' }, { name: 'temp', value: 1, time: t + 9 * 3600 }, { name: 'temp', value: 1, time: 5 }, { name: 'temp', value: 1, note: 'x'.repeat(201) }]) assert.equal((await p.ask('POST', `datasets/${set}/write`, bad)).status, 400, JSON.stringify(bad));
    await p.put(`datasets/${set}/write`, { name: 'temp', value: 35, time: Math.floor(t - 86400), note: 'by the glass one' }); const all = (await p.get(`datasets/${set}/points`, { name: 'temp', from: t - 2 * 86400, to: t + 7200 })).points; assert.deepEqual([all[0][1], all[0][2]], [35, 'hand']);
    assert.deepEqual((await p.trace(f)).length, 0, 'nothing starts by it'); const [log] = await p.log('value written'); assert.deepEqual([log.by, log.data.note, log.data.value], ['owner', 'by the glass one', 35]); assert.equal((await p.log('values put right')).length, 2);
    // What still waited in the connection is taken away, too, when it is asked for.
    await p.skip(1); await d.say({ now: { temp: 999 } }); const now = await p.time(); assert.deepEqual(await p.put(`datasets/${set}/forget`, { name: 'temp', from: now - 5, to: now + 5 }), { gone: 1 }); assert.ok(!(await read(p, set, 'temp')).points.some((x) => x[1] === 999));
  });
  it('a program of one\'s own listens: values and States as they come, nothing that is between people; the line ends with its key', async () => {
    const p = await open(), d = await p.device('lamp'), app = await p.put('apps', { name: 'wall' }), l = await p.link(`${app.key}/live`), got = (f) => until(() => l.got.some(f), 10);
    await p.flow({ name: 'secret', when: { of: 'all', point: 'temp', above: 5 }, steps: [{ notify: { text: 'for people' } }] });
    await post(d.key, { now: { temp: 7 }, state: { on: true } }); assert.ok(await got((m) => m.name === 'temp' && m.v === 7)); assert.ok(await got((m) => m.state?.on === true)); assert.ok(!l.got.some((m) => m.notice), JSON.stringify(l.got));
    await p.nap(); await post(d.key, { now: { temp: 3 } }); assert.ok(await got((m) => m.v === 3), 'also after a sleep'); l.ws.send('{"id":1}');
    await p.put(`apps/${app.id}/key`); assert.ok(await until(() => l.closed === 4001, 10), 'the key was changed'); await assert.rejects(p.link(`${app.key}/live`));
    const ai = await p.put('apps', { name: 'ai', ai: true }); await assert.rejects(p.link(`${ai.key}/live`)); await assert.rejects(p.link(`${d.key}/live`));
  });
  it('the trials with each other: a monthly bill from a long number, put right, asked of two, told in the morning; taken out and in again while it waits', async () => {
    const p = await open(), m = await p.device('meter', ['house']), valve = await p.joined('valve', ['house']), set = (await p.get(`devices/${m.id}`)).dataset;
    await p.at('18:00'); await post(m.key, { now: { kwh: 12345678.9 } }); await p.skip(10); await post(m.key, { now: { kwh: 12345690.4 } });
    await p.put(`datasets/${set}/write`, { name: 'kwh', value: 12345701.9, note: 'read by hand', device: m.id }); assert.deepEqual((await read(p, set, 'kwh')).points.map((x) => x[1]), [12345678.9, 12345690.4, 12345701.9], 'a long number by hand, among those of the device');
    await p.put(`datasets/${set}/adjust`, { name: 'kwh', from: 0, to: (await p.time()) + 60, add: 0.1 }); assert.deepEqual((await read(p, set, 'kwh')).points.map((x) => x[1]), [12345679, 12345690.5, 12345702], 'put right, and still whole');
    const f = await p.flow({ name: 'bill', when: { hand: true }, steps: [{ read: { of: m.id, point: 'kwh', over: '1d', how: 'rise', as: 'used' } }, { calc: { as: 'yen', is: 'round(answer.used * 31)' } },
      { ask: { text: '{{answer.yen}} yen. Shut the valve?', limit: '12h', as: 'shut', needs: 2 } }, { check: { answer: 'shut', is: true } }, { desired: { to: valve.id, set: { open: false } } }, { notify: { text: 'shut at {{answer.yen}}', later: '07:00', to: ['owner'] } }] });
    await p.at('20:00'); await p.put(`flows/${f}/start`); let q; assert.ok(await until(async () => (q = (await p.get('flows/asked')).asked[0]))); assert.equal(q.text, '713 yen. Shut the valve?', 'what a person wrote in its place counts');
    await p.nap(); await p.put(`flows/${f}/answer`, { run: q.run, yes: true }); await p.crash(); assert.equal((await p.get('flows/asked')).asked[0].said.length, 1, 'one said yes, and that outlives a sleep and a fall');
    const kai = { id: 'pkai', kind: 'person', hosts: [], secrets: [] }; assert.equal((await p.ask('POST', `flows/${f}/answer`, { run: q.run, yes: true }, { who: kai })).status, 200);
    const line = await p.link(valve.key); assert.ok(await isSet(line, 'open', false)); assert.deepEqual(await p.told(), ['713 yen. Shut the valve?', 'shut at 713']); const phones = async () => (await inside('home', 'what', p.ns)).filter((x) => x.text?.includes('shut at')).length; assert.equal(await phones(), 0); await p.at('07:01'); assert.ok(await until(async () => await phones() === 1), 'in the morning');
    // While it asks once more, the place is taken out, and put in elsewhere: the long numbers and the hand come along, the run that waited has ended.
    await p.put(`flows/${f}/start`); assert.ok(await until(async () => (await p.get('flows/asked')).asked.length === 1)); const out = await inside(p.ns, 'out'), n = await open(); await inside(n.ns, 'into', out);
    assert.deepEqual((await read(n, set, 'kwh')).points.map((x) => [x[1], x[2]]).at(-1), [12345702, m.id]); assert.equal((await n.get('flows/asked')).asked.length, 0); assert.equal((await n.get('across', { name: 'kwh', hours: 48 })).n, 3);
  });
  it('how long a pump ran: it says 0 or 1; the mean over a day, times 24, are the hours', async () => {
    const p = await open(), pump = await p.device('pump'); const f = await p.flow({ name: 'ran', when: { hand: true }, steps: [{ read: { of: pump.id, point: 'on', over: '1d', how: 'mean', as: 'part' } }, { calc: { as: 'hours', is: 'round(answer.part * 240) / 10' } }, { notify: { text: 'ran {{answer.hours}} h' } }] });
    for (let i = 0; i < 144; i++) { await post(pump.key, { now: { on: i >= 30 && i < 66 ? 1 : 0 } }); await inside(p.ns, 'skip', 600); }
    await p.put(`flows/${f}/start`); assert.ok(await until(async () => (await p.told()).length === 1)); assert.deepEqual(await p.told(), ['ran 6 h'], 'six hours of 24, by a value every ten minutes');
  });
  // ---- a button is a person's act (a trial: "person" on the event that starts it) ----
  it('home: a lamp was set by hand a moment ago; the button turns it over all the same, a Workflow that nobody pressed still leaves it alone', async () => {
    const p = await open(), lamp = await p.joined('lamp', ['light']), wall = await p.device('wall'), at = (when, power) => p.flow({ name: 'x', when, steps: [{ desired: { to: lamp.id, set: { power } } }] });
    const plain = await at({ of: wall.id, event: 'other' }, 'off'), turn = await p.flow({ name: 'turn', when: { of: wall.id, event: 'press', person: true }, steps: [{ branch: { if: { of: lamp.id, state: 'power', is: 'on' }, then: [{ desired: { to: lamp.id, set: { power: 'off' } } }], else: [{ desired: { to: lamp.id, set: { power: 'on' } } }] } }, { command: { to: lamp.id, name: 'beep' } }] });
    await p.put('desired', { to: lamp.id, set: { power: 'on' } }); await lamp.say({ state: { power: 'on' } });
    let n = 0; const press = (type) => post(wall.key, { boot: 1, events: [{ type, id: ++n }] });
    await press('other'); assert.ok(await until(async () => (await p.trace(plain)).length === 1)); assert.match(JSON.stringify(await p.trace(plain)), /left alone, set by hand a moment ago: lamp/); assert.equal((await p.get(`devices/${lamp.id}`)).desired.power, 'on');
    await press('press'); assert.ok(await isSet(lamp, 'power', 'off')); assert.ok(!/left alone/.test(JSON.stringify(await p.trace(turn))), 'neither what it sets nor the Command is held back');
    await lamp.say({ state: { power: 'off' } }); await press('press'); assert.ok(await isSet(lamp, 'power', 'on'));
    // What only a person may do stays so: the mark is for people on the screen, not for whoever finds the button.
    await p.put('guards', { to: lamp.id, name: 'power' }); await lamp.say({ state: { power: 'on' } }); await press('press'); assert.ok(await until(async () => /only a person may do this/.test(JSON.stringify(await p.trace(turn)))));
    for (const when of [{ of: wall.id, event: 'press', person: 1 }, { at: '07:00', person: true }, { of: wall.id, point: 'temp', above: 1, person: true }, { hook: 'automation', event: 'arrived', person: true }]) { const r = await p.ask('POST', 'flows', { name: 'x', when, steps: [] }); assert.equal(r.status, 400, JSON.stringify(when)); assert.match(r.body.error, /person/); }
  });
  it('the estimate for a day against what a day really takes: visiting, connected, and behind a clock', async () => {
    for (const [name, connected] of [['visits every ten minutes, two values', false], ['stays connected, says two values every five minutes', true]]) {
      const p = await open(), d = connected ? await p.joined('a') : await p.device('a'), id = d.id, every = connected ? 300 : 600; await p.put('desired', { to: id, set: { every } });
      const say = () => (connected ? d.say({ now: { temp: 20 + Math.random(), hum: 50 } }) : post(d.key, { now: { temp: 20 + Math.random(), hum: 50 } }));
      for (let i = 0; i < 12; i++) { await say(); await inside(p.ns, 'skip', every); }
      const before = await p.rows(), shift = () => inside(p.ns, 'raw', "SELECT value FROM about WHERE key = 'shift'"); let own = 0; await shift();
      const n = 86400 / every; for (let i = 0; i < n; i++) { await say(); own += await inside(p.ns, 'quiet', every).then((q) => q.rows - q.wrote); }
      const real = await p.rows() - before + own, said = (await inside(p.ns, 'day')).rowsWritten; console.log(`      ${name}: ${said} rows expected, ${real} written`); assert.ok(real / said < 1.4 && said / real < 1.4, `${name}: ${said} expected, ${real} written`);
    }
  });
});
