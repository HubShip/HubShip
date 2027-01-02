// The JavaScript library against the stand-in (test/stand-in.mjs): everything docs/guide/library.md promises.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { after, describe, it } from 'node:test';
import { Device } from '../clients/js/device.js';
import { standIn } from './stand-in.mjs';

const dir = mkdtempSync(join(tmpdir(), 'device-')); after(() => rmSync(dir, { recursive: true }));
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const until = async (fn, seconds = 10) => { for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(20)) if (await fn()) return true; return false; };
/** Every test has a stand-in of its own, so they can all run at the same time. hurry: everything that waits waits so many times shorter. */
const test = (name, fn) => it(name, async () => {
  const s = await standIn(), open = [];
  const make = (id, more = {}) => { const log = [], d = new Device({ url: s.connect, id, keep: false, hurry: 10, log: (x) => log.push(x), ...more }); d.words = log; open.push(d); return d; };
  const api = async (path, body) => (await fetch(`${s.api}/${path}`, body && { method: 'POST', body: JSON.stringify(body) })).json();
  try { await fn({ s, make, api, temps: (channel) => s.rows(channel).map((r) => r.data.temp) }); } finally { for (const d of open) d.stop(); s.close(); }
  for (const d of open) for (const line of d.words) assert.ok(!/http|[0-9a-f]{20}/.test(line), `a URL in the log: ${line}`);
});
describe('the JavaScript library', { concurrency: true }, () => {
test('connects, sends, receives settings as a whole, carries out Commands, changes and reports', async ({ s, make, api, temps }) => {
  const d = make('all', { model: 'pc', version: '1.0' }), settings = [], ran = [];
  d.onSettings((x) => settings.push(x)).onCommand('beep', async (a) => { await sleep(20); ran.push(a); }).onCommand('no', () => false).onCommand('bad', () => { throw new Error('x'); }).start();
  d.send('all', { temp: 1 }); d.send('all', { temp: 2 });
  assert.ok(await until(() => s.rows('all').length === 2)); assert.deepEqual(settings, [{}]);
  await api('settings', { to: 'all', set: { light: 'on', interval: 60 } }); await api('settings', { to: 'all', set: { light: 'off' } });
  assert.ok(await until(() => settings.at(-1)?.light === 'off')); assert.deepEqual(settings.at(-1), { light: 'off', interval: 60 });
  const ids = []; for (const name of ['beep', 'no', 'bad', 'unknown']) ids.push((await api('commands', { to: 'all', name, args: { n: 1 } })).id);
  assert.ok(await until(() => s.device('all').commands.every((c) => c.result)));
  assert.deepEqual(s.device('all').commands.map((c) => c.result), ['succeeded', 'failed', 'failed', 'failed']); assert.deepEqual(ran, [{ n: 1 }]);
  d.change({ light: 'on' }); d.report({ light: 'on', interval: 60 });
  assert.ok(await d.sync()); const v = s.device('all');
  assert.deepEqual([v.settings, v.state, v.model, v.version, v.urls], [{ light: 'on', interval: 60 }, { light: 'on', interval: 60 }, 'pc', '1.0', 1]);
  assert.ok(s.seen.agents.filter((a) => a.startsWith('HubShip-js/')).length >= 2); d.stop();
});
test('an own URL that is refused: connects again, and what was refused arrives; refused once more: it waits', async ({ s, make, api, temps }) => {
  const d = make('refused', { hurry: 20 }).start(); d.send('refused', { temp: 1 }); assert.ok(await until(() => d.sync())); // in such a hurry, a busy computer may miss the first time
  const urls = s.device('refused').urls; s.command({ revoke: 'refused' }); d.send('refused', { temp: 2 });
  assert.ok(await until(() => temps('refused').includes(2))); assert.deepEqual(temps('refused'), [1, 2]); assert.equal(s.device('refused').urls, urls + 1);
  s.command({ refuse: 2 }); s.command({ revoke: 'refused' }); const words = d.words.length; d.send('refused', { temp: 3 });
  assert.ok(await until(() => temps('refused').includes(3), 40)); assert.deepEqual(temps('refused'), [1, 2, 3]);
  const waits = d.words.slice(words).filter((w) => w.startsWith('again in')).map((w) => parseInt(w.slice(9))).filter((w) => w >= 60);
  assert.ok(waits[0] >= 60 && waits[0] <= 76 && waits[1] >= 120 && waits[1] <= 151, d.words.join(' | ')); d.stop();
});
test('no connection for a while: held, with the time it was measured; the pauses grow; oldest dropped when full', async ({ s, make, api, temps }) => {
  const d = make('away', { hold: 5 }).start(); assert.ok(await d.sync()); s.command({ down: true });
  const at = []; for (let i = 1; i <= 7; i++) { d.send('away', { temp: i }); at.push(Date.now()); await sleep(150); }
  assert.ok(await until(() => d.words.filter((w) => w.startsWith('again in')).length >= 5)); assert.deepEqual([d.held, d.dropped, d.connected], [5, 2, false]);
  s.command({ down: false }); assert.ok(await d.sync()); assert.deepEqual(temps('away'), [3, 4, 5, 6, 7]);
  for (const [i, r] of s.rows('away').entries()) assert.ok(Math.abs(Date.parse(r.time) - at[i + 2]) < 100, `${r.time} ${at[i + 2]}`); d.stop();
});
test('the answer is lost: sent again, and it is still one record', async ({ s, make, api, temps }) => {
  const d = make('lost').start(); assert.ok(await d.sync()); s.command({ forget: 1 }); d.send('lost', { temp: 1 }); d.send('lost', { temp: 2 });
  assert.ok(await d.sync()); assert.deepEqual(temps('lost').sort(), [1, 2]); assert.equal(s.rows('lost').filter((r) => r.replaced).length, 1); d.stop();
});
test('many records in one go keep their order and number', async ({ s, make, api, temps }) => {
  const d = make('many').start(); for (let i = 0; i < 1000; i++) d.send('many', { temp: i });
  assert.ok(await d.sync()); assert.deepEqual(temps('many'), Array.from({ length: 1000 }, (_, i) => i)); d.stop();
});
test('a Command that arrives twice is carried out once, also over a restart; one that is too late is not', async ({ s, make, api, temps }) => {
  const keep = join(dir, 'twice.json'); let ran = 0; const d = make('twice', { keep }).onCommand('beep', () => { ran++; }).start();
  assert.ok(await d.sync()); await api('commands', { to: 'twice', name: 'beep' }); assert.ok(await until(() => s.device('twice').done.length === 1));
  s.command({ again: 'twice' }); assert.ok(await until(() => s.device('twice').done.length === 2)); d.stop();
  const e = make('twice', { keep }).onCommand('beep', () => { ran++; }).start(); await e.sync(); s.command({ again: 'twice' });
  assert.ok(await until(() => s.device('twice').done.length === 3)); assert.equal(ran, 1); assert.ok(s.device('twice').done.every((x) => x.ok)); e.stop(); // while it is away
  await api('commands', { to: 'twice', name: 'beep', timeout: 0.05 }); await sleep(100); e.start(); await e.sync(); s.command({ again: 'twice' }); await sleep(100); assert.equal(ran, 1); e.stop();
});
test('its own URL is kept: a restart does not connect anew, another version does, and only the owner can read the file', async ({ s, make, api, temps }) => {
  const keep = join(dir, 'kept.json'), a = make('kept', { keep, version: '1' }); assert.ok(await a.sync()); assert.equal(statSync(keep).mode & 0o77, 0);
  const b = make('kept', { keep, version: '1' }); b.send('kept', { temp: 1 }); assert.ok(await b.sync()); assert.equal(s.device('kept').urls, 1);
  assert.ok(await make('kept', { keep, version: '2' }).sync()); assert.deepEqual([s.device('kept').urls, s.device('kept').version], [2, '2']);
  assert.ok(readFileSync(keep, 'utf8').includes(s.device('kept').key));
});
test('what can be moved: with every Command that is received; told once, and anew on a new URL, or when it is another', async ({ s, make }) => {
  const keep = join(dir, 'moved.json'), light = { light: { type: 'switch' } }, lamp = () => make('moved', { keep }).onCommand('beep', () => {}).onCommand('turn', () => {}).onCommand('test', () => {}).controls({ settings: light, commands: { turn: { args: { to: { min: 0, max: 180 } } }, test: null } });
  const a = lamp(); assert.ok(await a.sync()); assert.deepEqual(s.device('moved').controls, { settings: light, commands: { beep: {}, turn: { args: { to: { min: 0, max: 180 } } }, test: null } }); assert.ok(await lamp().sync()); assert.equal(s.device('moved').said, 1);
  s.command({ revoke: 'moved' }); const b = lamp(); await b.sync(); assert.ok(await until(() => b.sync())); assert.equal(s.device('moved').said, 2);
  const c = make('moved', { keep }).onCommand('beep', () => {}).start(); assert.ok(await c.sync()); assert.deepEqual(s.device('moved').controls, { settings: {}, commands: { beep: {} } }); c.controls({ settings: light }); assert.ok(await c.sync()); assert.deepEqual(s.device('moved').controls, { settings: light, commands: { beep: {} } }); c.stop();
  assert.ok(await make('moved', { keep }).sync()); assert.deepEqual([s.device('moved').controls, s.device('moved').said], [{}, 5]); const d = make('plain'); assert.ok(await d.sync()); assert.equal(s.device('plain').said, undefined); // a device that only measures says nothing of it
});
test('a line that is silent is noticed, and a quiet one is asked', async ({ s, make, api, temps }) => {
  const d = make('silent', { hurry: 30 }).start(); assert.ok(await until(() => d.sync())); d.words.length = 0; await sleep(4000); assert.equal(d.connected, true, d.words.join(' | ')); assert.ok(!d.words.some((w) => w.includes('dropped') || w.includes('no answer')), d.words.join(' | '));
  s.command({ mute: true }); d.send('silent', { temp: 1 }); assert.ok(await until(() => d.words.includes('no answer on the line'))); s.command({ mute: false });
  assert.ok(await until(() => s.rows('silent').length === 1)); d.stop();
});
test('changed here while something else arrives: the later one counts, and the settings handed over say so', async ({ s, make, api, temps }) => {
  const d = make('both'), got = []; d.onSettings((x) => got.push(x.light)); d.start(); assert.ok(await d.sync()); await api('settings', { to: 'both', set: { light: 'on' } }); await until(() => got.at(-1) === 'on');
  d.change({ light: 'off' }); assert.ok(await d.sync()); await sleep(50); assert.ok(!got.includes('off')); // it did that itself
  await api('settings', { to: 'both', set: { light: 'on' } }); assert.ok(await until(() => got.filter((x) => x === 'on').length === 2)); d.stop();
});
test('sync says when it did not work, and leaves nothing running', async ({ s, make, api, temps }) => {
  const d = make('sync'); d.send('sync', { temp: 1 }); s.command({ down: true }); const t = Date.now(); assert.equal(await d.sync(), false); assert.ok(Date.now() - t < 3000); s.command({ down: false });
  assert.equal(d.held, 1); assert.equal(await d.sync(), true); assert.deepEqual(temps('sync'), [1]); assert.equal(d.connected, false);
  // A program that calls sync() once comes to its end by itself.
  await promisify(execFile)('node', ['--input-type=module', '-e', `import { Device } from '${new URL('../clients/js/device.js', import.meta.url)}'; const d = new Device({ url: process.env.U, id: 'once', keep: false }); d.send('once', { temp: 1 }); if (!await d.sync()) process.exit(1);`], { env: { ...process.env, U: s.connect }, timeout: 10_000 });
  assert.deepEqual(temps('once'), [1]);
});
test('a certificate nobody has vouched for: nothing is said. One that is vouched for: it works', async () => {
  const t = await standIn({ tls: true }), cert = join(dir, 'cert'); writeFileSync(cert, t.cert);
  const go = (env) => promisify(execFile)('node', ['--input-type=module', '-e', `import { Device } from '${new URL('../clients/js/device.js', import.meta.url)}'; const d = new Device({ url: process.env.U, id: 'tls', keep: false, log: console.log }); d.send('tls', { temp: 1 }); console.log(await d.sync());`], { env: { ...process.env, ...env, U: t.connect }, timeout: 10_000 }).then((r) => r.stdout);
  try { const no = await go({}); assert.match(no, /cannot reach HubShip \(DEPTH_ZERO_SELF_SIGNED_CERT\)[^]*false/); assert.equal(t.seen.requests.length, 0); assert.match(await go({ NODE_EXTRA_CA_CERTS: cert }), /true/); assert.equal(t.rows('tls').length, 1); } finally { t.close(); }
});
test('Cloudflare answers itself: an hour, not a minute', async ({ s, make, api, temps }) => {
  const d = make('full', { hurry: 1 }); s.command({ answer: { status: 429, body: 'error code: 1027' } }); d.start();
  assert.ok(await until(() => d.words.some((w) => w.startsWith('again in')))); const w = parseInt(d.words.at(-1).slice(9)); assert.ok(w >= 3600 && w <= 7200, String(w)); d.stop();
});
});
