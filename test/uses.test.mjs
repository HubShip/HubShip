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
  it('a notebook: what a person did is written down by hand, as a device that is only a page of the screen: a number, and a line of text', async () => {
    const p = await open(), book = await p.device('notebook', [], { silence: 30 * 86400 }), set = (await p.get(`devices/${book.id}`)).dataset;
    await p.put(`devices/${book.id}/try`, { now: { harvest_kg: 12.5 }, events: [{ type: 'note', data: { text: 'watered house 1' } }] });
    await p.skip(60 * 24); await p.put(`devices/${book.id}/try`, { now: { harvest_kg: 8 }, events: [{ type: 'note', data: { text: 'cleaned the filter' } }] });
    assert.deepEqual((await read(p, set, 'harvest_kg')).points.map((x) => x[1]), [12.5, 8]);
    const notes = await p.log('note'); assert.deepEqual(notes.map((e) => e.data.text).sort(), ['cleaned the filter', 'watered house 1']);
    assert.deepEqual(notes.map((e) => [e.kind, e.by ?? null]), [['device', null], ['device', null]], 'but who wrote it is not kept: it counts as what the device said');
    assert.equal((await p.ask('POST', `devices/${book.id}/try`, { rows: { ago: [86400], harvest_kg: [3] } })).status, 200); assert.equal((await read(p, set, 'harvest_kg')).points.length, 2, 'and it cannot be written for yesterday: by hand there is only "now"');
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
