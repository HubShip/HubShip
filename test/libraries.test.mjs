// The libraries for JavaScript and Python, and the code of the guide for them, against the real product on this machine. How they
// behave when things go wrong is tested with the stand-in (client-js.test.mjs, clients/python/tests).
//   node --test test/libraries.test.mjs      (Python: uv)
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Device } from '../clients/js/device.js';
import { get, post, start, stopAll, until } from './local.mjs';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let hub, key; const channel = `lib${Date.now()}`;
before(async () => { hub = await (await start()).open(); key = await hub.key(); });
after(stopAll);

test('the library for JavaScript: both ways, and the same records once', async () => {
  const d = new Device({ url: hub.connect, id: 'js:1', model: 'test', version: '3' }), seen = [], did = [];
  try {
  d.onSettings((s) => seen.push(s)); d.onCommand('beep', (a) => { did.push(a); return true; });
  d.start();
  d.send(channel, { temp: 21 });
  await until(async () => (await get(`${key}/channels/${channel}?hours=1`)).data.records?.length === 1);
  await post(`${key}/settings`, { to: 'js:1', set: { light: 'on' } }); await until(() => seen.at(-1)?.light === 'on');
  const { id } = (await post(`${key}/commands`, { to: 'js:1', name: 'beep', args: { n: 2 } })).data; await until(async () => (await get(`${key}/commands/${id}`)).data.result === 'succeeded'); assert.deepEqual(did, [{ n: 2 }]);
  d.change({ light: 'off' }); await until(async () => (await get(`${key}/devices/js:1`)).data.settings.light === 'off');
  assert.equal((await get(`${key}/devices/js:1`)).data.version, '3'); d.controls({ settings: { light: { type: 'switch' } } }); await until(async () => (await get(`${key}/devices/js:1`)).data.controls.settings.light); assert.deepEqual((await get(`${key}/devices/js:1`)).data.controls.commands, { beep: {} });
  await hub.call(`devices/${(await get(`${key}/devices/js:1`)).data.id}/revoke`, {}); // it comes back by itself
  d.send(channel, { temp: 22 }); await until(async () => (await get(`${key}/channels/${channel}?hours=1`)).data.records.length === 2, 60);
  } finally { d.stop(); }
});
test('the library for Python: both ways', async () => {
  const code = `
import json, sys, time
from hubship import App, Device
connect, key = sys.argv[1:3]
d = Device(connect, id="py:1", model="test", version="3")
done, got = [], [{}]
d.on_settings(lambda s: got.append(s))
d.on_command("beep", lambda args: done.append(args) or True)
d.send(sys.argv[3], {"temp": 20.5})
assert d.sync()
a = App(key)
assert a.records(sys.argv[3], hours=1)[-1]["data"]["temp"] is not None
a.set("py:1", {"light": "on"})
end = time.time() + 20
while got[-1].get("light") != "on" and time.time() < end: d.sync(); time.sleep(.1)
assert got[-1]["light"] == "on", got
d.change({"light": "off"}); d.sync()
assert a.device("py:1")["settings"]["light"] == "off"
assert a.device("py:1")["controls"]["commands"] == {"beep": {}}
print("good")
`;
  const out = await new Promise((done) => execFile('uv', ['run', '--project', join(root, 'clients/python'), 'python', '-c', code, hub.connect, key, channel], { cwd: mkdtempSync(join(tmpdir(), 'py-')), env: { ...process.env, PYTHONPATH: join(root, 'clients/python') } }, (e, o, err) => done(o + err)));
  assert.match(out, /^good$/m, out);
});
