// More uses than the five the product was shaped on (docs/research/use-case-catalog.ja.md): each scene is a use that
// the list calls "fits" or "fits with a little care", done with nothing but what is there. A scene that could not be
// written would mean the list is wrong. Where something is missing, the scene shows how far one gets without it.
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { base, isSet, mf, open, post, until } from './place-stage.mjs';

after(() => mf.dispose());
/** A device that visits says the same value every five minutes, for so long. */
const says = async (p, d, now, minutes) => { for (let left = minutes; left > 0; left -= 5) { await p.skip(5); await post(d.key, { now }); } };
const read = async (p, set, name, query = {}) => { const t = await p.time(); return p.get(`datasets/${set}/points`, { name, from: t - 3 * 86400 + 7200, to: t + 60, ...query }); };

describe('more uses, with what is there', { concurrency: 4 }, () => {
  it('shop: a fridge too warm for ten minutes is told, and when it is cold again; a door left open is told only after closing time', async () => {
    const p = await open(), fridge = await p.device('fridge', ['cold']), door = await p.device('back door');
    await p.flow({ name: 'fridge', when: { of: ['cold'], point: 'temp', above: 8, back: 1, for: '10m', calm: '5m' }, steps: [{ notify: { text: '{{dataset}} is at {{value}}' } }], after: [{ notify: { text: '{{dataset}} is cold again' } }] });
    await p.flow({ name: 'door', when: { of: door.id, state: 'door', is: 'open', for: '5m' }, steps: [{ check: { between: ['21:00', '07:00'] } }, { notify: { text: 'the back door is open' } }] });
    await p.at('14:00');
    await post(door.key, { state: { door: 'open' } }); await post(fridge.key, { now: { temp: 9 } }); await says(p, fridge, { temp: 5 }, 20); // the door of the fridge was open for a moment
    await post(door.key, { state: { door: 'closed' } });
    assert.deepEqual(await p.told(), [], 'a warm moment is nothing, and by day the back door may stand open');
    await says(p, fridge, { temp: 9.5 }, 20); assert.deepEqual(await p.told(), ['fridge is at 9.5']);
    await says(p, fridge, { temp: 4 }, 15); assert.deepEqual(await p.told(), ['fridge is at 9.5', 'fridge is cold again']);
    await p.at('22:00'); await post(door.key, { state: { door: 'open' } }); await says(p, fridge, { temp: 4 }, 10);
    assert.equal((await p.told()).at(-1), 'the back door is open');
  });
  it('home: movement is told only while nobody is home: "away" is the State of a device that is only a switch on the screen', async () => {
    const p = await open(), eye = await p.device('hall'), mode = await p.device('mode');
    const f = await p.flow({ name: 'movement', when: { of: eye.id, event: 'motion' }, steps: [{ check: { of: mode.id, state: 'away', is: true } }, { notify: { text: 'something moves in the {{device}}' } }] });
    await post(mode.key, { state: { away: false } }); await post(eye.key, { events: [{ type: 'motion', id: 1 }] });
    await post(mode.key, { state: { away: true } }); await post(eye.key, { events: [{ type: 'motion', id: 2 }] });
    assert.ok(await until(async () => (await p.trace(f)).length === 2)); assert.deepEqual(await p.told(), ['something moves in the hall']);
    assert.match(JSON.stringify(await p.trace(f)), /away is false: stopped/, 'and why nothing was told the first time can be read');
  });
  it('home: nothing moved for twelve hours where someone lives alone: told once, and told when it moves again', async () => {
    const p = await open(), eye = await p.joined('living room');
    await p.flow({ name: 'quiet', when: { of: eye.id, state: 'moving', is: false, for: '12h' }, steps: [{ notify: { text: 'nothing moved for twelve hours' } }], after: [{ notify: { text: 'it moves again' } }] });
    await eye.say({ state: { moving: false } }); await p.pass(11 * 60, [eye]); await eye.say({ state: { moving: true } }); await eye.say({ state: { moving: false } });
    await p.pass(11 * 60, [eye]); assert.deepEqual(await p.told(), []);
    await p.pass(90, [eye]); assert.deepEqual(await p.told(), ['nothing moved for twelve hours']);
    await eye.say({ state: { moving: true } }); assert.ok(await until(async () => (await p.told()).length === 2));
  });
  it('one\'s own programs: a nightly job that did not report is told by its name; a site that refuses is told', async () => {
    const p = await open(), job = await p.device('backup', [], { silence: 26 * 3600 });
    await p.flow({ name: 'jobs', when: { of: 'all', silent: true }, steps: [{ notify: { text: '{{device}} did not run' } }], after: [{ notify: { text: '{{device}} ran again' } }] });
    for (let day = 0; day < 3; day++) { await post(job.key, { events: [{ type: 'done', id: day + 1, data: { files: 120 + day } }] }); await p.skip(24 * 60); }
    assert.deepEqual(await p.told(), []);
    await p.skip(3 * 60); assert.deepEqual(await p.told(), ['backup did not run']);
    await post(job.key, { events: [{ type: 'done', id: 9 }] }); assert.ok(await until(async () => (await p.told()).length === 2));
    const f = await p.flow({ name: 'site', when: { every: '1h' }, steps: [{ call: { url: 'https://refuses.example/health', method: 'GET' } }] });
    await p.skip(61); assert.ok(await until(async () => (await p.told()).some((t) => /A Step failed/.test(t))), JSON.stringify(await p.told()));
    assert.match(JSON.stringify(await p.trace(f)), /it answered 400/);
  });
  it('field: dry soil opens the valve for five minutes, but not when rain is forecast: the forecast is another service\'s answer', async () => {
    const p = await open(), soil = await p.device('soil', ['bed 1']), valve = await p.joined('valve', ['bed 1', 'valve']);
    const flow = (name, url) => p.flow({ name, when: { at: '06:00' }, steps: [{ check: { of: ['bed 1'], point: 'moist', below: 30 } }, { call: { url, method: 'GET', keep: { rain: 'daily.rain' } } }, { check: { answer: 'rain', is: false } }, { command: { to: ['bed 1', 'valve'], name: 'open', args: { sec: 300 }, ttl: 600 } }] });
    await p.at('05:00'); await post(soil.key, { now: { moist: 22 } });
    const rainy = await flow('water', 'https://works.example/forecast?rainy'); await p.skip(70);
    assert.ok(await until(async () => (await p.trace(rainy))[0]?.status !== 'running')); assert.equal(valve.commands.length, 0); assert.match(JSON.stringify(await p.trace(rainy)), /the answer's rain is true: stopped/);
    await p.put(`flows/${rainy}/remove`); await flow('water', 'https://works.example/forecast?dry'); await post(soil.key, { now: { moist: 21 } }); await p.skip(24 * 60);
    assert.ok(await until(() => valve.commands.length === 1)); assert.deepEqual(valve.commands[0].args, { sec: 300 });
  });
  it('workshop: where a cart was last seen: each receiver says which tags it sees, as its own State', async () => {
    const p = await open(), dock = await p.joined('dock'), hall = await p.joined('hall');
    await p.flow({ name: 'cart 3 gone', when: { of: 'all', state: 'cart3', is: true }, steps: [{ notify: { text: 'cart 3 is at the {{device}}' } }] });
    await dock.say({ state: { cart3: true, cart7: true } }); await dock.say({ state: { cart3: null } }); await hall.say({ state: { cart3: true } });
    assert.ok(await until(async () => (await p.told()).length === 2)); assert.deepEqual(await p.told(), ['cart 3 is at the dock', 'cart 3 is at the hall']);
    assert.deepEqual((await p.get('devices')).devices.filter((d) => d.state?.cart3).map((d) => d.name), ['hall']);
  });
  it('home: one button on the wall sets a whole room: several kinds of device, each in its own way', async () => {
    const p = await open(), button = await p.joined('button'), lamp = await p.joined('lamp', ['living', 'light']), blind = await p.joined('blind', ['living', 'blind']), remote = await p.joined('remote', ['living', 'tv']);
    await p.flow({ name: 'film', when: { of: button.id, event: 'press' }, steps: [{ desired: { to: ['living', 'light'], set: { power: 'on', level: 20 } } }, { desired: { to: ['living', 'blind'], set: { open: 0 } } }, { command: { to: ['living', 'tv'], name: 'ir', args: { send: 'power' } } }] });
    await button.say({ events: [{ type: 'press', id: 1 }] });
    assert.ok(await isSet(lamp, 'level', 20)); assert.ok(await isSet(blind, 'open', 0)); assert.ok(await until(() => remote.commands.length === 1));
  });
  it('a count that only goes up, and a position: how exactly a number is kept', async () => {
    const p = await open(), meter = await p.device('meter'), set = (await p.get(`devices/${meter.id}`)).dataset;
    await post(meter.key, { now: { kwh: 12345678.9, small: 1234.567, lat: 35.681236, lon: 139.767125 } });
    const got = Object.fromEntries(await Promise.all(['kwh', 'small', 'lat', 'lon'].map(async (n) => [n, (await read(p, set, n)).points[0][1]])));
    assert.equal(got.small, 1234.567, 'seven digits come back as they went in');
    assert.equal(got.kwh, 12345680, 'a large count keeps its first seven digits only: the last two here are lost');
    const metres = Math.hypot((got.lat - 35.681236) * 111_000, (got.lon - 139.767125) * 91_000);
    assert.ok(metres > 1 && metres < 6, `a position east of 100 degrees keeps four places behind the point: it is off by ${metres.toFixed(2)} m`);
  });
  it('rain by the day: the sum of a day is in what is kept, though no screen shows it', async () => {
    const p = await open(), gauge = await p.device('rain'), set = (await p.get(`devices/${gauge.id}`)).dataset;
    await p.at('09:00'); for (const mm of [0.5, 1.5, 0, 2]) { await post(gauge.key, { now: { rain: mm } }); await p.skip(120); }
    await p.at('09:00'); for (const mm of [4, 6]) { await post(gauge.key, { now: { rain: mm } }); await p.skip(120); }
    const days = (await read(p, set, 'rain', { by: 'day', east: 9 * 3600 })).hours.map((d) => Number((d.mean * d.n).toFixed(3)));
    assert.deepEqual(days, [4, 10]);
  });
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
    await p.flow({ name: 'weather', when: { every: '1h' }, steps: [{ call: { url: 'https://works.example/weather?here', method: 'GET', keep: { temp: 'current.temperature_2m', sky: 'current.sky' } } }, { keep: { as: outside.id, values: { temp: 'answer.temp' }, state: { sky: 'answer.sky' } } }] });
    await p.skip(3 * 60 + 5);
    assert.ok(await until(async () => (await read(p, set, 'temp')).points.length === 3)); const temps = (await read(p, set, 'temp')).points.map((x) => x[1]);
    assert.deepEqual(temps.map((t, i) => Number((t - temps[0]).toFixed(1))), [0, 1, 2], 'one value an hour'); assert.equal((await p.get(`devices/${outside.id}`)).state.sky, 'clear');
  });
  it('a page in a browser as a device: from another site it can send, but it is not let read the answer', async () => {
    const p = await open(), phone = await p.device('phone'), set = (await p.get(`devices/${phone.id}`)).dataset;
    // A plain POST is sent by a browser without asking first; the value goes in.
    const r = await fetch(`${base}/${phone.key}`, { method: 'POST', headers: { Origin: 'https://example.com' }, body: JSON.stringify({ now: { lux: 310 } }) });
    assert.equal(r.status, 200); assert.deepEqual((await read(p, set, 'lux')).points.map((x) => x[1]), [310]);
    // But the answer (what it should be like, its Commands) is not opened to a page of another site, and neither is asking first.
    assert.equal(r.headers.get('Access-Control-Allow-Origin'), null);
    assert.equal((await fetch(`${base}/${phone.key}`, { method: 'OPTIONS', headers: { Origin: 'https://example.com', 'Access-Control-Request-Method': 'POST' } })).status, 404);
  });
});
