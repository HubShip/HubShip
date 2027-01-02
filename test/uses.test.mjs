// The five typical uses (docs/spec.md, chapter 20; and some of docs/research/use-case-catalog.ja.md), each in a HubShip of its own:
// devices, Automations and programs do what such a place needs, over days, with a clock that is moved on (clock.js).
// A scene that could not be written, or only in a roundabout way, shows that something is missing; "gap:" says so in the scene.
//   node --test test/uses.test.mjs
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, describe, test } from 'node:test';
import { get, post, start, stopAll, until } from './local.mjs';
const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR, clock = new URL('./clock.js', import.meta.url).pathname, servers = [];
after(() => { stopAll(); for (const s of servers) { s.close(); s.closeAllConnections(); } });
const all = (...x) => ({ all: x.map(([field, op, value]) => ({ field, op, value })) }), record = (channel, of) => ({ on: 'record', channel, ...(of ? { of } : {}) }), state = (channel, of) => ({ ...record(channel, of), on: 'state' });
const notify = (text, more) => ({ do: 'notify', text, ...more }), set = (items, to) => ({ do: 'set', items, ...(to ? { to } : {}) });

/** One HubShip in Tokyo, and what a scene does with it. */
async function open() {
  const hub = await (await start({ main: clock })).open(), key = await hub.key(), me = { hub, key }; await hub.call('options', { zone: 'Asia/Tokyo' });
  const skip = async (ms) => { const r = await get(`${hub.origin}/console/-clock?ms=${ms}`); assert.equal(r.status, 200, hub.log().slice(-800)); return r.data.now; };
  me.skip = (minutes) => skip(minutes * MINUTE); me.now = () => skip(0);
  /** On to the next time it is so late in Tokyo (and, if said, on this day of the week: 1 is Monday). */
  me.at = async (hm, day) => { const [h, m] = hm.split(':').map(Number), now = await me.now(), t = (now + 9 * HOUR) % DAY; let by = (h * HOUR + m * MINUTE - t + DAY) % DAY; if (day !== undefined) while (new Date(now + by + 9 * HOUR).getUTCDay() !== day) by += DAY; await skip(by); };
  me.device = async (id, tags) => { const { url } = (await post(hub.connect, { id })).data, d = { url, id, send: async (channel, data) => { const r = await post(`${url}/${channel}`, data); assert.equal(r.status, 200, JSON.stringify(r.data)); return r.data; } }; d.d = (await get(`${key}/devices/${id}`)).data.id; if (tags) await me.ok(`devices/${d.d}`, { tags }); return d; };
  me.ok = async (path, body) => { const r = await hub.call(path, body); assert.equal(r.status, 200, `${path}: ${JSON.stringify(r.data)}`); return r.data; };
  me.make = async (name, when, check, ...then) => (await me.ok('automations', { name, when, ...(check?.read ? { read: check.read } : {}), ...['back', 'until'].reduce((o, k) => (check?.[k] ? { ...o, [k]: check[k] } : o), {}), if: Object.fromEntries(Object.entries(check ?? {}).filter(([k]) => !['read', 'back', 'until'].includes(k))), then })).id; // read: values looked at first; back: when it is over
  me.told = async () => (await hub.get('notices')).notices.map((n) => n.text).reverse(); me.runs = async (id) => (await hub.get(`automations/${id}/runs`)).runs;
  me.settings = async (d) => (await get(`${key}/devices/${d.id}`)).data.settings; me.read = async (channel, q = 'hours=24') => (await get(`${key}/channels/${channel}?${q}`)).data.records;
  /** A device that stays connected. */
  me.line = async (d) => { const ws = new WebSocket(d.url.replace('http', 'ws')); d.ws = ws; d.settings = null; d.commands = []; ws.onmessage = ({ data }) => { if (data === 'pong') return; const m = JSON.parse(data); if (m.settings) d.settings = m.settings; for (const c of m.commands ?? []) if (!d.commands.some((x) => x.id === c.id)) d.commands.push(c); }; await until(() => d.settings); return d; };
  return me;
}
/** Somebody else's service: answers what it is told to, and remembers what it was asked. */
async function service(answers = []) { const s = createServer(async (q, r) => { let t = ''; for await (const p of q) t += p; s.heard.push({ url: q.url, headers: q.headers, body: t && JSON.parse(t) }); r.statusCode = answers.shift() ?? 200; r.end(s.answer ? JSON.stringify(s.answer()) : undefined); }); s.heard = []; servers.push(s); await new Promise((r) => s.listen(0, '127.0.0.1', r)); s.host = `127.0.0.1:${s.address().port}`; return s; }

describe('the five uses', { concurrency: 3 }, () => {
  test('home', async (t) => {
    const p = await open();
    await t.test('a button turns on every light; one that came later is lit by the next press', async () => {
      const button = await p.device('button'), one = await p.line(await p.device('lamp 1', ['light'])); await p.make('Lights', record('button'), all(['press', '=', 'short']), set({ light: 'on' }, { tag: 'light' }));
      await button.send('button', { press: 'long' }); assert.deepEqual(await p.settings(one), {}); await button.send('button', { press: 'short' }); await until(() => one.settings.light === 'on');
      const two = await p.device('lamp 2', ['light']); assert.deepEqual(await p.settings(two), {}); await button.send('button', { press: 'short' }); assert.equal((await p.settings(two)).light, 'on');
    });
    await t.test('at seven on weekdays the remote control says "heater on"; no value anywhere', async () => {
      await p.at('23:00', 0); const remote = await p.line(await p.device('remote')), id = await p.make('Morning', { on: 'time', at: '07:00' }, { days: [1, 2, 3, 4, 5] }, { do: 'command', to: remote.d, name: 'ir', args: { send: 'heater on' }, timeout: 600 });
      await p.skip(7 * 24 * 60); await until(() => remote.commands.length === 5); const r = await p.runs(id);
      assert.deepEqual(r.filter((x) => x.what === 'ran').map((x) => new Date(x.at + 9 * HOUR).toISOString().slice(11, 16)), Array(5).fill('07:00')); assert.deepEqual(r.filter((x) => x.what !== 'ran').map((x) => x.what), ['check']);
    });
    await t.test('a window left open for ten minutes is told once, and that it is closed only after that; a short airing is not told at all', async () => {
      const w = await p.device('window'); await p.make('Window', state('window'), { ...all(['open', '=', true]), for: 10, back: [notify('{device} is closed')] }, notify('{device} is still open'));
      const was = (await p.told()).length, told = async () => (await p.told()).slice(was);
      await w.send('window', { open: true }); await p.skip(9); await w.send('window', { open: false }); await p.skip(30); await w.send('window', { open: false }); assert.deepEqual(await told(), []);
      await w.send('window', { open: true }); await p.skip(120); await w.send('window', { open: true }); assert.deepEqual(await told(), ['window is still open']); await w.send('window', { battery: 80 }); assert.equal((await told()).length, 1, 'a record that says nothing of the window changes nothing');
      await w.send('window', { open: false }); await w.send('window', { open: false }); assert.deepEqual(await told(), ['window is still open', 'window is closed']);
    });
    await t.test('a phone comes home: the porch is lit in the evening, and not at noon', async () => {
      const porch = await p.device('porch'), id = await p.make('Home', { on: 'webhook' }, { between: ['17:00', '06:00'] }, set({ light: 'on' }, porch.d)), { url } = (await p.hub.get('automations')).automations.find((a) => a.id === id), hook = `${p.hub.origin}/${url}`;
      await p.at('12:00'); await post(hook, ''); assert.deepEqual(await p.settings(porch), {}); await p.at('19:00'); await post(hook, ''); assert.equal((await p.settings(porch)).light, 'on');
    });
    await t.test('movement is told only while nobody is home', async () => {
      const eye = await p.device('eye'), house = await p.device('house'), a = await p.make('Movement', record('hall'), { read: [{ name: 'away', setting: 'away', of: house.d, how: 'last' }], ...all(['away', '=', true]) }, notify('something moves'));
      const was = (await p.told()).length, told = async () => (await p.told()).slice(was); await eye.send('hall', {}); assert.deepEqual(await told(), []); assert.deepEqual([(await p.runs(a))[0].field, (await p.runs(a))[0].value], ['away', null]);
      await p.ok(`devices/${house.d}/settings`, { set: { away: true } }); await eye.send('hall', {}); assert.deepEqual(await told(), ['something moves']);
    });
    await t.test('leaving while one of the windows is open is told', async () => {
      const w = []; for (const n of ['north', 'south']) w.push(await p.device(n, ['window'])); await w[0].send('windows', { open: false }); await w[1].send('windows', { open: true }); await p.skip(3 * 24 * 60); // the newest counts, however old
      const id = await p.make('Left', { on: 'webhook' }, { read: [{ name: 'open', channel: 'windows', field: 'open', of: { tag: 'window' }, how: 'max' }], ...all(['open', '=', true]) }, notify('a window is open')), { url } = (await p.hub.get('automations')).automations.find((x) => x.id === id), was = (await p.told()).length;
      await post(`${p.hub.origin}/${url}`, ''); await w[1].send('windows', { open: false }); await post(`${p.hub.origin}/${url}`, ''); assert.deepEqual((await p.told()).slice(was), ['a window is open']);
    });
    await t.test('someone lives alone: nothing moved for twelve hours is told once, and again only after something moved', async () => {
      const k = await p.device('kitchen'); await p.make('Quiet', state('moved'), { none: 12 * 60 }, notify('nothing moved for twelve hours')); const was = (await p.told()).length, n = async () => (await p.told()).slice(was).length;
      for (let i = 0; i < 5; i++) { await k.send('moved', {}); await p.skip(6 * 60); } assert.equal(await n(), 0); await p.skip(7 * 60); assert.equal(await n(), 1); await p.skip(48 * 60); assert.equal(await n(), 1); await k.send('moved', {}); await p.skip(13 * 60); assert.equal(await n(), 2);
    });
  });

  test('farm', async (t) => {
    const p = await open(), house = { tag: 'house 1' }, s = [await p.device('sensor 1', ['house 1']), await p.device('sensor 2', ['house 1'])], fan = await p.line(await p.device('fan', ['house 1 fan']));
    await t.test('over 32 degrees for 15 minutes the fan runs, and it is told once; cool again, it stops; an hour of days later the same', async () => {
      const hot = await p.make('Hot', state('climate', house), { ...all(['temp', '>', 32]), for: 15 }, set({ fan: 'on' }, { tag: 'house 1 fan' }), notify('{device}: {temp}', { every: 60 })); await p.make('Cool', record('climate', house), all(['temp', '<', 31]), set({ fan: 'off' }, { tag: 'house 1 fan' }));
      const say = async (a, b, minutes) => { for (let m = 0; m < minutes; m += 5) { await s[0].send('climate', { temp: a }); await s[1].send('climate', { temp: b }); await p.skip(5); } };
      await say(35, 32.5, 10); assert.equal(fan.settings.fan, undefined); await say(35, 32.5, 10); await until(() => fan.settings.fan === 'on'); assert.deepEqual(await p.told(), ['sensor 1: 35', 'sensor 2: 32.5']);
      await say(31.5, 31.5, 30); assert.equal(fan.settings.fan, 'on'); await say(29, 29, 5); await until(() => fan.settings.fan === 'off'); assert.equal((await p.told()).length, 2); assert.ok((await p.runs(hot)).some((r) => r.what === 'ran'));
      // Each sensor counts for itself there: the cool one stops the fan that the other started.
      await say(35, 29, 20); assert.equal((await p.settings(fan)).fan, 'off');
    });
    await t.test('two sensors in one house: the hottest counts, for both together; one that stopped at 35 degrees does not count for ever', async () => {
      const two = [await p.device('east', ['house 2']), await p.device('west', ['house 2'])], f = await p.device('fan 2'), read = [{ name: 'hottest', channel: 'climate', field: 'temp', of: { tag: 'house 2' }, within: 30, how: 'max' }], when = state('climate', { tag: 'house 2' });
      const hot = await p.make('Hot 2', when, { read, ...all(['hottest', '>', 32]), for: 15, until: all(['hottest', '<', 30]), back: [set({ fan: 'off' }, f.d)] }, set({ fan: 'on' }, f.d), notify('house 2: {hottest}'));
      const was = (await p.told()).length, told = async () => (await p.told()).slice(was), is = async () => (await p.settings(f)).fan, say = async (a, b, minutes) => { for (let m = 0; m < minutes; m += 5) { if (a !== null) await two[0].send('climate', { temp: a }); await two[1].send('climate', { temp: b }); await p.skip(5); } };
      await say(35, 25, 10); assert.equal(await is(), undefined); await say(36, 25, 30); await say(31, 25, 10); assert.equal(await is(), 'on'); assert.deepEqual(await told(), ['house 2: 36'], 'once, not once for each sensor'); await say(29, 25, 5); assert.equal(await is(), 'off');
      await say(35, 25, 20); assert.equal(await is(), 'on'); await say(null, 25, 25); assert.equal(await is(), 'on'); await say(null, 25, 15); assert.equal(await is(), 'off', 'the east one has been silent for over half an hour');
      await say(35, 25, 5); await p.skip(5); await two[0].send('climate', { temp: 20 }); await p.skip(30); assert.equal((await told()).length, 2, 'cool again within the 15 minutes'); assert.ok((await p.runs(hot)).length);
    });
    await t.test('a broken sensor is replaced: the new one takes its identifier, or only its tag, and the record goes on', async () => {
      const old = await p.device('soil 3', ['field']); await old.send('soil', { wet: 40 }); await p.skip(60);
      const fresh = await p.device('board-77', ['field']); await fresh.send('soil', { wet: 42 }); assert.deepEqual((await p.read('soil', 'hours=24&tag=field')).map((r) => r.data.wet), [40, 42]);
      const again = await p.device('soil 3'); assert.equal(again.d, old.d); assert.equal((await post(`${old.url}/soil`, { wet: 0 })).status, 404); await again.send('soil', { wet: 41 }); assert.deepEqual((await p.read('soil', `hours=24&device=${old.d}`)).map((r) => r.data.wet), [40, 41]);
    });
    await t.test('one that has stopped coming is told by its name, once, and anew after it was back', async () => {
      const a = await p.device('tank', ['water']), b = await p.device('gate', ['water']); await p.ok(`devices/${b.d}`, { name: 'The gate' }); await p.make('Silent', { on: 'stopped', minutes: 30, of: { tag: 'water' } }, { back: [notify('{device} is back')] }, notify('{device} does not answer'));
      const was = (await p.told()).length, told = async () => (await p.told()).slice(was), pass = async (n) => { for (let m = 0; m < n; m += 10) { await a.send('level', { cm: 80 }); await p.skip(10); } };
      await a.send('level', { cm: 80 }); await b.send('level', { cm: 10 }); await pass(180); assert.deepEqual(await told(), ['The gate does not answer']); await b.send('level', { cm: 10 }); await pass(60); assert.deepEqual(await told(), ['The gate does not answer', 'The gate is back', 'The gate does not answer']);
    });
    await t.test('dry soil opens the valve for five minutes, at most once an hour, and not when rain is forecast: the forecast is the answer of another service', async () => {
      let rain = 0; const sky = await service(); sky.answer = () => ({ daily: { rain: [rain, 9] } }); await p.ok('hosts', { host: sky.host }); const ask = await p.make('Forecast', { on: 'time', at: '05:00' }, null, { do: 'call', url: `http://${sky.host}/forecast`, method: 'GET', into: 'forecast', keep: { rain: 'daily.rain.0' } });
      const fetched = async () => { const n = sky.heard.length; await p.ok(`automations/${ask}/run`, {}); await until(async () => sky.heard.length > n && (await p.runs(ask))[0].what === 'called'); }; await fetched(); assert.deepEqual((await p.read('forecast', 'hours=1')).map((r) => r.data), [{ rain: 0 }]);
      const soil = await p.device('bed'), valve = await p.line(await p.device('valve')); await p.make('Water', record('bed'), { read: [{ name: 'rain', channel: 'forecast', field: 'rain', within: 36 * 60, how: 'last' }], ...all(['wet', '<', 20], ['rain', '<', 5]) }, { do: 'command', to: valve.d, name: 'open', args: { seconds: 300 }, timeout: 120, every: 60 });
      for (let i = 0; i < 13; i++) { await soil.send('bed', { wet: 15 }); await p.skip(10); } await until(() => valve.commands.length === 3); assert.deepEqual(valve.commands[0].args, { seconds: 300 }); // thirteen records in two hours and ten minutes
      rain = 20; await fetched(); await p.skip(90); await soil.send('bed', { wet: 15 }); assert.equal(valve.commands.length, 3);
    });
    await t.test('the lowest of last night is told at seven; the days are summed up at midnight, and last year goes', async () => {
      const d = await p.device('outside'); await p.at('20:00'); const t0 = await p.now(); await d.send('outside', Array.from({ length: 9 }, (_, i) => ({ time: new Date(t0 - (8 - i) * HOUR).toISOString(), data: { temp: 10 + i } })));
      await p.make('Night', { on: 'time', at: '07:00' }, null, notify('lowest {temp.min}', { of: { channel: 'outside', hours: 11 } })); await p.make('Days', { on: 'time', at: '00:00' }, null, { do: 'sum', channel: 'outside', every: 'day', fields: ['temp'], how: ['avg', 'min', 'max'], into: 'outside_daily' }); await p.make('Old', { on: 'time', at: '03:00' }, null, { do: 'delete', channel: 'outside', days: 365 });
      await p.skip(6 * 60); await d.send('outside', { temp: 2.1 }); await p.at('07:30'); assert.equal((await p.told()).at(-1), 'lowest 2.1'); const daily = await p.read('outside_daily', 'hours=48'); assert.deepEqual(daily.map((r) => [r.time.slice(11), r.data]), [['00:00:00.000+09:00', { temp_avg: 14, temp_min: 10, temp_max: 18 }]]);
      await p.skip(370 * 24 * 60); await p.skip(5); assert.deepEqual(await p.read('outside', `from=${new Date(t0 - DAY).toISOString()}&to=${new Date(t0 + 2 * DAY).toISOString()}`), []); assert.ok((await p.read('outside_daily', `hours=${400 * 24}`)).length >= 1);
    });
  });

  test('mountain', async (t) => {
    const p = await open(), kids = []; for (const n of [1, 2, 3]) kids.push(await p.device(`c${n}`, ['hill'])); // the relay connects once for each of them, with its identifier
    await t.test('a relay brings six hours for three, twice: all there once, at the right times, and nobody is alarmed by what is old', async () => {
      const now = await p.now(), alarm = await p.make('Rain', record('rain'), all(['mm', '>', 30]), notify('rain')), rows = (k) => Array.from({ length: 36 }, (_, i) => ({ time: new Date(now - (36 - i) * 10 * MINUTE).toISOString(), data: { mm: i * k } }));
      await p.ok('settings', { to: { tag: 'hill' }, set: { interval: 600 } }); let answer; for (const twice of [1, 2]) for (const [i, d] of kids.entries()) answer = await d.send('rain', rows(i + 1)); assert.deepEqual(answer.settings, { interval: 600 });
      const got = await p.read('rain', 'hours=7&device=c2'); assert.equal(got.length, 36); assert.ok(got.every((r, i) => r.data.mm === i * 2 && Date.parse(r.time) === now - (36 - i) * 10 * MINUTE)); assert.deepEqual(await p.told(), []); assert.equal((await p.runs(alarm))[0].what, 'old');
    });
    await t.test('a card of twenty days ago goes to its place; what was changed comes with the next answer, after days', async () => {
      const at = await p.now() - 20 * DAY; await kids[0].send('rain', [{ time: new Date(at).toISOString(), data: { mm: 99 } }]); assert.deepEqual((await p.read('rain', `from=${new Date(at - HOUR).toISOString()}&to=${new Date(at + HOUR).toISOString()}`)).map((r) => r.data.mm), [99]);
      await p.ok('settings', { to: 'c1', set: { interval: 3600 } }); await p.skip(3 * 24 * 60); assert.deepEqual((await kids[0].send('rain', { mm: 0 })).settings, { interval: 3600 }); assert.deepEqual((await kids[1].send('rain', { mm: 0 })).settings, { interval: 600 });
    });
    await t.test('a whole month of silence: its own URL has run out, and connecting anew gives the same device', async () => {
      await p.skip(30 * 24 * 60); assert.equal((await post(`${kids[2].url}/rain`, { mm: 1 })).status, 404); const back = await p.device('c3'); assert.equal(back.d, kids[2].d); await back.send('rain', { mm: 1 }); assert.deepEqual((await get(`${p.key}/devices/c3`)).data.tags, ['hill']);
    });
  });

  test('shops', async (t) => {
    const p = await open(), screens = []; for (const n of [1, 2, 3]) screens.push(await p.device(`screen ${n}`, ['screen', `shop ${n}`])); const [one, two, three] = screens; await p.line(one); await p.line(two);
    const report = (d) => post(d.url, { state: { picture: d.settings?.picture } });
    await t.test('a picture for every screen; who is behind is seen, and catches up; one shop has its own', async () => {
      const put = async (name, bytes) => `${p.hub.origin}/${(await p.ok(`files?name=${name}`, bytes)).url}`, summer = await put('summer.png', new Uint8Array(1_500_000).fill(7)); await p.ok('settings', { to: { tag: 'screen' }, set: { picture: summer } });
      for (const d of [one, two]) { await until(() => d.settings.picture === summer); await report(d); } assert.equal((await (await fetch(summer)).arrayBuffer()).byteLength, 1_500_000);
      const behind = async () => (await get(`${p.key}/devices`)).data.devices.filter((d) => d.tags.includes('screen') && d.state?.picture !== d.settings.picture).map((d) => d.identifier); assert.deepEqual(await behind(), ['screen 3']);
      await p.line(three); await until(() => three.settings.picture === summer); await report(three); assert.deepEqual(await behind(), []);
      const opening = await put('opening.png', new Uint8Array(10)); await p.ok('settings', { to: { tag: 'shop 2' }, set: { picture: opening } }); await until(() => two.settings.picture === opening); assert.equal(one.settings.picture, summer);
      // gap: setting all screens again takes the exception of shop 2 away. What is set is set on each device; the last one counts.
      await p.ok('settings', { to: { tag: 'screen' }, set: { picture: summer } }); await until(() => two.settings.picture === summer);
    });
    await t.test('the visitors of each shop, summed up by the day', async () => {
      const doors = []; for (const n of [1, 2]) doors.push(await p.device(`door ${n}`, [`shop ${n}`])); await p.make('Visitors', { on: 'time', at: '00:00' }, null, { do: 'sum', channel: 'visitors', every: 'day', fields: ['guests'], how: ['sum', 'count'], into: 'visitors_daily' }, { do: 'sum', channel: 'visitors', every: 'day', fields: ['guests'], how: ['sum'], into: 'visitors_by_shop', by: { tags: ['shop 1', 'shop 2', 'shop 3'] } }, { do: 'sum', channel: 'visitors', every: 'day', fields: ['guests'], how: ['sum', 'avg'], into: 'visitors_all', by: 'all' });
      await p.at('10:00'); for (let i = 0; i < 4; i++) { await doors[0].send('visitors', { guests: 3 }); await doors[1].send('visitors', { guests: 5 }); await p.skip(60); } await p.at('00:10');
      assert.deepEqual((await p.read('visitors_daily', 'hours=48')).map((r) => r.data).sort((a, b) => a.guests_sum - b.guests_sum), [{ guests_sum: 12, guests_count: 4 }, { guests_sum: 20, guests_count: 4 }]);
      assert.deepEqual((await p.read('visitors_by_shop', 'hours=48')).map((r) => [r.time.slice(11, 19), r.device, r.data]), [['00:00:00', null, { 'shop 1': 12, 'shop 2': 20 }]]); assert.deepEqual((await p.read('visitors_all', 'hours=48')).map((r) => r.data), [{ guests_sum: 32, guests_avg: 4 }]);
    });
    await t.test('a fridge too warm for ten minutes is told; opening it for a moment is not', async () => {
      const f = await p.device('fridge'); await p.make('Fridge', state('fridge'), { ...all(['temp', '>', 8]), for: 10 }, notify('fridge at {temp}')); const say = async (temp, n) => { for (let i = 0; i < n; i++) { await f.send('fridge', { temp }); await p.skip(5); } }, was = (await p.told()).length, told = async () => (await p.told()).slice(was);
      await say(9, 1); await say(5, 4); assert.deepEqual(await told(), []); await say(9.5, 6); assert.deepEqual(await told(), ['fridge at 9.5']); await say(4, 3); await say(9, 4); assert.deepEqual(await told(), ['fridge at 9.5', 'fridge at 9']);
    });
    await t.test('the back door, open for five minutes, is told only after closing time, even when it was opened before', async () => {
      const d = await p.device('back door'); await p.make('Door', state('door'), { ...all(['open', '=', true]), for: 5, between: ['21:00', '07:00'] }, notify('the back door is open')); const was = (await p.told()).length, told = async () => (await p.told()).slice(was);
      await p.at('14:00'); await d.send('door', { open: true }); await p.skip(60); await d.send('door', { open: false }); assert.deepEqual(await told(), []);
      await p.at('22:00'); await d.send('door', { open: true }); await p.skip(10); assert.deepEqual(await told(), ['the back door is open']); await d.send('door', { open: false });
      await p.at('20:30'); await d.send('door', { open: true }); await p.at('20:59'); assert.equal((await told()).length, 1); await p.at('21:10'); assert.equal((await told()).length, 2, 'opened at 20:30, and still open at closing time');
    });
  });

  test('factory', async (t) => {
    const p = await open(); let machines = [];
    await t.test('twelve machines with the same program and one URL become twelve devices, each with its first settings', async () => {
      await p.make('New', { on: 'registered' }, null, set({ interval: 10 }), { do: 'tag', add: ['machine'] }); const r = await Promise.all(Array.from({ length: 12 }, (_, i) => post(p.hub.connect, { id: `m${i + 1}`, model: 'press' }))); assert.ok(r.every((x) => x.status === 200 && x.data.settings.interval === 10));
      assert.equal((await get(`${p.key}/devices`)).data.devices.length, 12); machines = r.map((x, i) => ({ id: `m${i + 1}`, url: x.data.url }));
      assert.ok((await get(`${p.key}/devices`)).data.devices.every((d) => d.tags.join() === 'machine'));
    });
    await t.test('the count goes to the display of the workshop, and only the newest matters', async () => {
      const wall = await p.device('wall'); await p.make('Count', record('made'), null, set({ made: '{made}' }, wall.d)); for (let k = 1; k <= 5; k++) await Promise.all(machines.map((m) => post(`${m.url}/made`, { made: k * 10 })));
      assert.equal(String((await p.settings(wall)).made), '50'); assert.equal(typeof (await p.settings(wall)).made, 'number', 'a number that arrived stays a number'); assert.equal((await p.read('made', 'hours=1')).length, 60);
      await p.line(wall); assert.equal(wall.settings.made, 50);
      await p.make('Total', record('made'), { read: [{ name: 'total', channel: 'made', field: 'made', of: { tag: 'machine' }, how: 'sum' }] }, set({ total: '{total}' }, wall.d)); await post(`${machines[0].url}/made`, { made: 65 }); await until(() => wall.settings.total === 11 * 50 + 65);
      const rows = async () => (await get(`${p.hub.origin}/console/-clock?rows`)).data, cost = async () => { await rows(); for (const m of machines) await post(`${m.url}/made`, { made: 70 }); return (await rows()).read / 12; }, first = await cost(), then = await cost(); t.diagnostic(`rows read for each record, with the total of 12: ${first}, then ${then}`); assert.ok(then < 40, `${then}`); await until(() => wall.settings.total === 12 * 70);
    });
    await t.test('a machine stops: the system of the factory is called, again until it answers; if it never does, it is told', async () => {
      const mes = await service([503, 503]), dead = await service(Array(20).fill(503)); for (const s of [mes, dead]) await p.ok('hosts', { host: s.host }); await p.ok('secrets', { name: 'mes', value: 'key-1' });
      const call = (s) => ({ do: 'call', url: `http://${s.host}/stopped`, headers: { Authorization: 'Bearer {secret.mes}' }, body: { machine: '{device}', why: '{why}' } }), id = await p.make('Stopped', record('run'), all(['running', '=', false]), call(mes));
      await post(`${machines[3].url}/run`, { running: false, why: 'oil {secret.mes}' }); for (let i = 0; i < 8 && mes.heard.length < 3; i++) await p.skip(1); await until(async () => (await p.runs(id))[0].what === 'called');
      assert.deepEqual(mes.heard.map((h) => h.body), Array(3).fill({ machine: 'm4', why: 'oil {secret mes}' })); assert.equal(mes.heard[0].headers.authorization, 'Bearer key-1'); assert.equal(new Set(mes.heard.map((h) => h.headers['idempotency-key'])).size, 1);
      const never = await p.make('Never', record('alarm'), null, call(dead)); await post(`${machines[0].url}/alarm`, {}); for (let i = 0; i < 20; i++) await p.skip(20); assert.equal((await p.runs(never))[0].what, 'failed'); assert.ok((await p.hub.get('notices')).notices.filter((n) => n.say?.[0] === 'callFailed').map((n) => n.say[1]).join() === 'Never', 'a call that was given up is told');
    });
    await t.test('a job at night that did not report is told; where a cart was last seen', async () => {
      const job = await p.device('backup'); await p.make('Backup', state('backup'), { none: 25 * 60 }, notify('the backup did not run')); const was = (await p.told()).length; for (let i = 0; i < 3; i++) { await p.at('02:00'); await job.send('backup', { ok: true }); await p.skip(1); } assert.equal((await p.told()).length, was); await p.skip(26 * 60); assert.equal((await p.told()).at(-1), 'the backup did not run');
      const gates = [await p.device('gate a'), await p.device('gate b')]; await gates[0].send('seen', { tag: 'cart 7' }); await p.skip(5); await gates[1].send('seen', { tag: 'cart 7' }); await gates[0].send('seen', { tag: 'cart 8' }); const last = (await p.read('seen', 'hours=24&where=' + encodeURIComponent('tag=cart 7'))).at(-1); assert.equal(last.device, gates[1].d);
    });
  });
});
