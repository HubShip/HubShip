// The Workflows of the guide (docs/guide/recipes.md and recipes.ja.md), as they stand there: each is read out of the page, kept in a
// place of its own, and its Trigger is made to happen. So the page cannot say what does not run. The clock is moved on
// instead of waited for; another service is the stand-in of test/place-hub.js.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, describe, it } from 'node:test';
import { base, inside, isSet, mf, open as place, OWNER, post, until } from './place-stage.mjs';

after(() => mf.dispose());

/** What the test says in Japanese, as the English page has it. Tags, and the texts of notices. */
const TAGS = { 'ハウス': 'greenhouse', '温度': 'temperature', '換気扇': 'fan', '窓': 'window', 'ボタン': 'button', '雨量': 'rain gauge', '水やり': 'watering', '外の明かり': 'outdoor lights', '電気メーター': 'electricity meter', '天窓': 'skylight', '扉': 'door', '明かり': 'light', 'エアコン': 'air conditioner', '水位': 'water level', '居間': 'living room', '暖房': 'heating', '果樹': 'fruit trees' };
const SAID = {
  '北の棚 が 33 度。15分、続いている': '北の棚 is at 33°C, for 15 minutes now', '北の棚 の温度が、治まった': 'The temperature of 北の棚 is fine again', '水位計 が、来なくなった': '水位計 does not come any more', '水位計 が、戻った': '水位計 is back',
  '北の窓 が、10分、開いている': '北の窓 has been open for 10 minutes', 'きのうからの雨が 6 ミリ。水やりは、休み': '6 mm of rain since yesterday. No watering today', '玄関の鍵が、閉まらなかった': 'The front door did not lock', '今日の電気が、11 kWh をこえた': 'Electricity today: more than 11 kWh',
  '温度計 の温度が、6時間、動いていない': 'The temperature of 温度計 has not moved for 6 hours', '1時間に 24 ミリ。天窓を閉めた': '24 mm in an hour. The skylights were told to close', '夜に、裏口 が開いた': '裏口 opened at night', '土の水分 の電池が、15%': 'Battery of 土の水分: 15%', '出かける用意を、した': 'Everything is ready for going out',
  'kai が opened': 'kai: opened', '北の棚: 平均より高い': '北の棚: 平均より高い', '北の棚 が 33 度': '北の棚 is at 33°C', '裏口 が、10分、開いている': '裏口 has been open for 10 minutes', '8 度。暖房を入れますか': '8°C. Switch the heating on?', '川 の水位が 90 cm': 'Water level at 川: 90 cm',
  '川 の水位が 90 cm。見ましたか': 'Water level at 川: 90 cm. Have you seen it?', '川 の水位が 90 cm。まだ、だれも見ていません': 'Water level at 川: 90 cm. Nobody has looked yet', '池 の電池が、12%': 'Battery of 池: 12%', '(2) 門 の電池が、25% / 池 の電池が、12%': '(2) Battery of 門: 25% / Battery of 池: 12%', '水道とガスのメーターを、読んでください': 'Please read the water and gas meters',
};
const who = { ...OWNER, hosts: [...OWNER.hosts, 'api.open-meteo.com', 'judge.example', 'hooks.slack.com', 'discord.com', 'ntfy.sh', 'api.line.me'], secrets: [...OWNER.secrets, 'hook_secret', 'judge_token', 'slack_hook', 'discord_hook', 'ntfy_topic', 'line_token', 'line_to'] };
const keep = async (p, def) => { const r = await p.ask('POST', 'flows', def, { who }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.id; };

for (const [file, id, en] of [['recipes.md', '<ID of the device>', true], ['recipes.ja.md', '<デバイスの ID>', false]]) describe(`the Workflows of the guide: ${file}`, { concurrency: 4 }, () => {
  const page = readFileSync(new URL(`../docs/guide/${file}`, import.meta.url), 'utf8'), written = [...page.matchAll(/^## (\d+)\. [^\n]*\n[\s\S]*?```json\n([\s\S]*?)```/gm)].map((m) => [Number(m[1]), m[2]]);
  /** The settings of one of them, with the device it names put in. */
  const recipe = (n, device = 'd00000000000') => JSON.parse(written.find(([k]) => k === n)[1].replaceAll(id, device));
  const in_ = (table, x) => { if (!en) return x; assert.ok(Object.hasOwn(table, x), `not in the table of the English page: ${x}`); return table[x]; }, says = (x) => in_(SAID, x);
  const open = async () => { const p = await place(), { device } = p, tags = (l = []) => l.map((x) => in_(TAGS, x)); p.device = (name, l, more) => device(name, tags(l), more); p.joined = async (name, l, more) => { const d = await device(name, tags(l), more), link = await p.link(d.key); link.id = d.id; return link; }; return p; };
  const told = async (p, inJapanese) => { const text = says(inJapanese); assert.ok(await until(async () => (await p.told()).includes(text), 20), `${text} <- ${JSON.stringify(await p.told())}`); };
  it('all twenty-eight are on the page', () => { assert.deepEqual(written.map(([n]) => n), Array.from({ length: 28 }, (_, i) => i + 1)); });

  it('1: hot for a while, told; fine again, told', async () => {
    const p = await open(), d = await p.device('北の棚', ['ハウス']); await keep(p, recipe(1));
    await post(d.key, { now: { temp: 33 } }); await p.skip(14); assert.deepEqual(await p.told(), []);
    await p.skip(2); await told(p, '北の棚 が 33 度。15分、続いている');
    await post(d.key, { now: { temp: 31 } }); await p.skip(1); assert.equal((await p.told()).length, 1, 'not under 30 yet');
    await post(d.key, { now: { temp: 29 } }); await told(p, '北の棚 の温度が、治まった');
  });
  it('2: a device stops talking, and comes back', async () => {
    const p = await open(), d = await p.device('水位計'); await keep(p, recipe(2));
    await post(d.key, {}); await p.skip(11); await told(p, '水位計 が、来なくなった');
    await post(d.key, {}); await told(p, '水位計 が、戻った');
  });
  it('3: hot: the fan runs; fine: it stops', async () => {
    const p = await open(), s = await p.device('温度計', ['ハウス', '温度']), fan = await p.joined('換気扇', ['ハウス', '換気扇']); await keep(p, recipe(3));
    await post(s.key, { now: { temp: 31 } }); await p.skip(4); assert.equal(fan.desired?.fan, undefined);
    await p.skip(2); assert.ok(await isSet(fan, 'fan', 'on'));
    await post(s.key, { now: { temp: 26 } }); assert.ok(await isSet(fan, 'fan', 'off'));
  });
  it('4: a window left open', async () => {
    const p = await open(), w = await p.device('北の窓', ['窓']); await keep(p, recipe(4));
    await post(w.key, { state: { window: 'open' } }); await p.skip(9); assert.deepEqual(await p.told(), []);
    await p.skip(2); await told(p, '北の窓 が、10分、開いている');
  });
  it('5: a button switches the light, to and fro', async () => {
    const p = await open(), b = await p.device('ボタン', ['ボタン']), light = await p.joined('明かり'); await keep(p, recipe(5, light.id));
    await post(b.key, { boot: 1, events: [{ type: 'press', id: 1 }] }); assert.ok(await isSet(light, 'light', 'on'));
    await light.say({ state: { light: 'on' } });
    await post(b.key, { boot: 1, events: [{ type: 'press', id: 2 }] }); assert.ok(await isSet(light, 'light', 'off'));
  });
  it('6: watering in the morning; after rain, a rest', async () => {
    const p = await open(), rain = await p.device('雨量計', ['雨量']), valve = await p.joined('水やり', ['水やり']); await keep(p, recipe(6));
    await p.at('06:25'); await p.skip(10);
    assert.ok(await until(() => valve.commands.length === 1)); assert.deepEqual([valve.commands[0].name, valve.commands[0].args], ['water', { sec: 120 }]); assert.deepEqual(await p.told(), []);
    await post(rain.key, { now: { rain: 6 } }); await p.at('06:25'); await p.skip(10);
    await told(p, 'きのうからの雨が 6 ミリ。水やりは、休み'); assert.equal(valve.commands.length, 1);
  });
  it('7: the lights go on before sunset', async () => {
    const p = await open(), light = await p.joined('外の明かり', ['外の明かり']);
    assert.equal((await p.ask('POST', 'flows', recipe(7))).status, 400, 'not before the place says where it lies');
    await p.put('settings', { where: [35.68, 139.77] }); const f = await keep(p, recipe(7));
    const { next } = (await p.get('flows')).flows.find((x) => x.id === f), now = await p.time(), tokyo = new Date((next + 9 * 3600) * 1000).toISOString().slice(11, 16);
    assert.ok(next > now && next < now + 86400 && tokyo > '15:30' && tokyo < '19:00', tokyo); // half an hour before sunset in Tokyo, whatever the season
    await p.skip(24 * 60 + 5); assert.ok(await isSet(light, 'light', 'on'));
  });
  it('8: the door is locked at night; if it does not lock, that is told', async () => {
    const p = await open(), lock = await p.joined('玄関', [], { silence: 7 * 86400 }); await keep(p, recipe(8, lock.id));
    await lock.say({ state: { lock: 'open' } });
    await p.at('22:58'); await p.skip(3); assert.ok(await until(() => lock.commands.length === 1)); assert.equal(lock.commands[0].name, 'lock');
    await lock.say({ state: { lock: 'locked' }, done: [{ id: lock.commands[0].id }] }); await p.skip(5); assert.deepEqual(await p.told(), [], 'locked in time: nothing is told');
    await lock.say({ state: { lock: 'open' } }); await p.at('22:58'); await p.skip(3); assert.ok(await until(() => lock.commands.length === 2));
    await p.skip(4); await told(p, '玄関の鍵が、閉まらなかった');
  });
  it('9: more electricity today than was meant', async () => {
    const p = await open(), m = await p.device('メーター', ['電気メーター']); await keep(p, recipe(9));
    await p.at('10:00'); await post(m.key, { now: { kwh: 100 } }); await p.skip(30); await post(m.key, { now: { kwh: 109 } }); assert.deepEqual(await p.told(), []);
    await p.skip(30); await post(m.key, { now: { kwh: 111 } }); await told(p, '今日の電気が、11 kWh をこえた');
  });
  it('10: a value that no longer moves', async () => {
    const p = await open(), s = await p.device('温度計', ['温度'], { silence: 7200 }); await keep(p, recipe(10));
    for (let i = 0; i < 14; i++) { await post(s.key, { now: { temp: i < 2 ? 20 + i : 21 } }); await p.skip(30); } // it moved, six and a half hours ago
    await post(s.key, { now: { temp: 21 } }); await told(p, '温度計 の温度が、6時間、動いていない');
  });
  it('11: heavy rain shuts the skylight', async () => {
    const p = await open(), r = await p.device('雨量計', ['雨量']), w = await p.joined('天窓', ['天窓']); await keep(p, recipe(11));
    await post(r.key, { now: { rain: 8 } }); await p.skip(10); await post(r.key, { now: { rain: 8 } }); await p.skip(10); assert.equal(w.desired?.window, undefined);
    await post(r.key, { now: { rain: 8 } }); assert.ok(await isSet(w, 'window', 'closed')); await told(p, '1時間に 24 ミリ。天窓を閉めた');
  });
  it('12: a door that opens is told at night only', async () => {
    const p = await open(), d = await p.device('裏口', ['扉'], { silence: 7 * 86400 }); await keep(p, recipe(12));
    await p.at('12:00'); await post(d.key, { state: { door: 'open' } }); await post(d.key, { state: { door: 'closed' } }); assert.deepEqual(await p.told(), []);
    await p.at('23:00'); await post(d.key, { state: { door: 'open' } }); await told(p, '夜に、裏口 が開いた');
  });
  it('13: a battery that runs low', async () => {
    const p = await open(), d = await p.device('土の水分', [], { silence: 7200 }); await keep(p, recipe(13));
    await post(d.key, { state: { battery: 15 } }); await p.skip(59); assert.deepEqual(await p.told(), []);
    await p.skip(2); await told(p, '土の水分 の電池が、15%');
  });
  it('14: "going out", started by hand', async () => {
    const p = await open(), light = await p.joined('明かり', ['明かり']), air = await p.joined('エアコン', ['エアコン']), f = await keep(p, recipe(14));
    await p.put(`flows/${f}/start`); assert.ok(await isSet(light, 'light', 'off')); assert.ok(await isSet(air, 'power', 'off')); await told(p, '出かける用意を、した');
  });
  it('15: something outside says so, and signs it', async () => {
    const p = await open(), f = await keep(p, recipe(15)), { key } = await p.put(`flows/${f}/key`), body = JSON.stringify({ id: 7, action: 'opened', sender: { login: 'kai' } });
    const say = async (mark) => (await fetch(`${base}/${key}`, { method: 'POST', headers: { 'X-Hub-Signature-256': mark }, body })).json();
    assert.deepEqual(await say('sha256=made-up'), { ok: true }); assert.deepEqual(await p.told(), [], 'not signed: told that it arrived, and nothing starts');
    assert.deepEqual(await say('sha256=good'), { ok: true }); await told(p, 'kai が opened');
  });
  it('16: the weather outside, kept as values', async () => {
    const p = await open(), d = await p.device('外'), f = await keep(p, recipe(16, d.id)), set = (await p.get(`devices/${d.id}`)).dataset;
    await p.skip(61); assert.ok(await until(async () => { await p.skip(1); return (await p.trace(f))[0]?.status === 'complete'; }), JSON.stringify(await p.trace(f)));
    const t = await p.time(), read = async (name) => (await p.get(`datasets/${set}/points`, { name, from: t - 7200, to: t + 60 })).points.map((x) => x[1]);
    assert.deepEqual([(await read('out_temp')).at(-1), (await read('out_rain')).at(-1)], [7.5, 0.4]);
    const call = (await inside('home', 'what', f))[0]; assert.deepEqual([call.method, call.keep], ['GET', { temp: 'current.temperature_2m', rain: 'current.precipitation' }]);
  });
  it('17: another program judges', async () => {
    const p = await open(), d = await p.device('北の棚', ['ハウス']), f = await keep(p, recipe(17));
    await post(d.key, { now: { temp: 29 } }); await p.skip(11);
    assert.ok(await until(async () => { await p.skip(1); return (await p.trace(f))[0]?.status === 'complete'; }), JSON.stringify(await p.trace(f)));
    await told(p, '北の棚: 平均より高い');
    const call = (await inside('home', 'what', f))[0]; assert.deepEqual(call.body, { device: '北の棚', now: '29', mean: '29' }); assert.equal(call.headers.Authorization, 'Bearer {{secret.judge_token}}', 'the Secret is put in by Home only');
  });
  // 18 to 21: told somewhere else than a browser. What goes out is looked at; the services themselves are not called.
  const sentBy = async (p, f) => { assert.ok(await until(async () => { await p.skip(1); return (await p.trace(f))[0]?.status === 'complete'; }), JSON.stringify(await p.trace(f))); return (await inside('home', 'what', f))[0]; };
  it('18: to Slack, with the part of the address that is its key kept as a Secret', async () => {
    const p = await open(), d = await p.device('水位計'), f = await keep(p, recipe(18)); await post(d.key, {}); await p.skip(11);
    const c = await sentBy(p, f); assert.deepEqual([c.url, c.body], ['https://hooks.slack.com/services/{{secret.slack_hook}}', { text: says('水位計 が、来なくなった') }]);
    assert.equal((await p.ask('POST', 'flows', recipe(18))).status, 400, 'not before the owner allowed where it goes');
  });
  it('19: to Discord', async () => {
    const p = await open(), d = await p.device('北の棚', ['ハウス']), f = await keep(p, recipe(19)); await post(d.key, { now: { temp: 33 } }); await p.skip(16);
    const c = await sentBy(p, f); assert.deepEqual([c.url, c.body], ['https://discord.com/api/webhooks/{{secret.discord_hook}}', { content: says('北の棚 が 33 度'), allowed_mentions: { parse: [] } }]);
  });
  it('20: to ntfy, as plain text', async () => {
    const p = await open(), d = await p.device('裏口', ['扉'], { silence: 7 * 86400 }), f = await keep(p, recipe(20)); await post(d.key, { state: { door: 'open' } }); await p.skip(11);
    const c = await sentBy(p, f); assert.deepEqual([c.url, c.headers, c.body], ['https://ntfy.sh/{{secret.ntfy_topic}}', { Title: 'HubShip' }, says('裏口 が、10分、開いている')]);
  });
  it('21: to LINE, where the key is in a header', async () => {
    const p = await open(), d = await p.device('水位計'), f = await keep(p, recipe(21)); await post(d.key, {}); await p.skip(11);
    const c = await sentBy(p, f); assert.deepEqual([c.url, c.headers, c.body], ['https://api.line.me/v2/bot/message/push', { Authorization: 'Bearer {{secret.line_token}}' }, { to: '{{secret.line_to}}', messages: [{ type: 'text', text: says('水位計 が、来なくなった') }] }]);
  });
  // 22 to 24: Steps that are trials (calc, ask, notify to).
  it('22: how dry the air is, worked out and kept as a value', async () => {
    const p = await open(), d = await p.device('北の棚', ['ハウス']), air = await p.device('ハウスの空気'), set = (await p.get(`devices/${air.id}`)).dataset, f = await keep(p, recipe(22, air.id));
    await p.skip(11); await post(d.key, { now: { temp: 30, humid: 50 } }); await p.skip(10);
    const kept = async () => { const t = await p.time(); return (await p.get(`datasets/${set}/points`, { name: 'vpd', from: t - 3600, to: t + 60 })).points.map((x) => Number(x[1].toFixed(2))); };
    assert.ok(await until(async () => (await kept()).length === 1), JSON.stringify(await p.trace(f))); assert.deepEqual(await kept(), [2.12]);
    assert.equal((await p.trace(f)).at(-1).status, 'stopped', 'nothing had come yet: nothing kept');
  });
  it('23: asked first; yes sets it going', async () => {
    const p = await open(), d = await p.device('居間の温度', ['居間']), heater = await p.joined('ストーブ', ['暖房']), f = await keep(p, recipe(23));
    await post(d.key, { now: { temp: 14 } }); await post(d.key, { now: { temp: 8 } }); await told(p, '8 度。暖房を入れますか');
    const [q] = (await p.get('flows/asked')).asked; assert.equal(heater.desired?.heat, undefined); await p.put(`flows/${f}/answer`, { run: q.run, yes: true }); assert.ok(await isSet(heater, 'heat', 'on'));
  });
  it('24: at night to the owner only, by day to all', async () => {
    const night = await open(), day = await open(), run = async (p, hm) => { const d = await p.device('川', ['水位']), f = await keep(p, recipe(24)); await p.at(hm); await post(d.key, { now: { level: 90 } }); await p.skip(6); await told(p, '川 の水位が 90 cm'); return (await p.trace(f))[0].trace.at(-1); };
    assert.match(await run(night, '23:00'), /then\.1 notify: told: to the phones of 1 chosen$/); assert.match(await run(day, '12:00'), /else\.1 notify: told$/);
  });
  it('25: the owner is asked first; without a yes, everyone is told', async () => {
    const silent = await open(), seen = await open(), begin = async (p) => { const d = await p.device('川', ['水位']), f = await keep(p, recipe(25)); await post(d.key, { now: { level: 90 } }); await p.skip(6); await told(p, '川 の水位が 90 cm。見ましたか'); return f; };
    const f1 = await begin(silent); assert.match((await silent.trace(f1))[0].trace[0], /ask: asked/); await silent.skip(11); await told(silent, '川 の水位が 90 cm。まだ、だれも見ていません');
    const f2 = await begin(seen), [q] = (await seen.get('flows/asked')).asked; await seen.put(`flows/${f2}/answer`, { run: q.run, yes: true });
    assert.ok(await until(async () => (await seen.trace(f2))[0].status === 'stopped')); await seen.skip(11); assert.equal((await seen.told()).length, 1);
  });
  it('26: the share of a day is added to the sum so far', async () => {
    const p = await open(), tree = await p.device('りんご', ['果樹']), sum = await p.device('りんごの積算'), set = (await p.get(`devices/${sum.id}`)).dataset; await keep(p, recipe(26, sum.id));
    const kept = async () => { const t = await p.time(); return (await p.get(`datasets/${set}/points`, { name: 'warmth', from: t - 3 * 86400 + 7200, to: t + 60 })).points.map((x) => x[1]); };
    for (const [lo, hi, so] of [[12, 24, [8]], [14, 26, [8, 18]]]) { await p.at('06:00'); await post(tree.key, { now: { temp: lo } }); await p.at('14:00'); await post(tree.key, { now: { temp: hi } }); await p.at('00:06'); assert.ok(await until(async () => JSON.stringify(await kept()) === JSON.stringify(so)), JSON.stringify(await kept())); }
  });
  it('27: small notices wait for the morning and go as one', async () => {
    const p = await open(), a = await p.device('門'), b = await p.device('池'); await keep(p, recipe(27)); const pushes = async () => (await inside('home', 'what', p.ns)).filter((m) => m.title).map((m) => m.text);
    await p.at('22:00'); await post(a.key, { state: { battery: 25 } }); await post(b.key, { state: { battery: 12 } }); await told(p, '池 の電池が、12%'); assert.deepEqual(await pushes(), []);
    await p.at('07:01'); assert.ok(await until(async () => (await pushes()).length === 1)); assert.deepEqual(await pushes(), [says('(2) 門 の電池が、25% / 池 の電池が、12%')]);
  });
  it('28: on the last day of the month', async () => { const p = await open(); await keep(p, recipe(28)); await p.skip(31 * 24 * 60 + 60); assert.ok((await p.told()).filter((x) => x === says('水道とガスのメーターを、読んでください')).length >= 1); });
});
