// A trial (docs/research/methods-by-function.ja.md, chapter 18): what can be operated on a device, in one form, written
// by people here or said by the device; the answer of a Command waited for; and what changes when the device has no
// URL of its own and only says a name. The shapes here are for finding out, not a specification.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { Device } from '../clients/js/device.js';
import { install, sleep, stopAll, until } from './local.mjs';

let a;
const at = 'namespaces/main', get = async (path) => (await a.call(`${at}/${path}`)).data, put = async (path, body = {}) => { const r = await a.call(`${at}/${path}`, body); assert.equal(r.status, 200, JSON.stringify(r.data)); return r.data; };
const say = async (address, message) => { const r = await fetch(address, { method: 'POST', body: JSON.stringify(message) }); return { status: r.status, data: r.ok ? await r.json() : null }; };
const listed = async (name) => (await get('devices')).devices.filter((d) => d.name === name);
const controls = async (id) => (await get(`devices/${id}`)).controls.map((c) => `${c.part ? c.part + '/' : ''}${c.name} ${c.from}`).sort();
/** What a screen does when a button is pressed: the Command goes out, and its answer is waited for. */
const press = async (id, name, args = null, patience = 15) => {
  const t0 = Date.now(), sent = await put('commands', { to: id, name, args }); let done = null;
  await until(async () => (done = (await get(`devices/${id}`)).commands.find((c) => c.id === sent.id))?.done, patience * 20);
  return { ms: Date.now() - t0, result: done?.done ? JSON.parse(done.result) : undefined, reached: sent.now };
};
before(async () => { a = await install(8933); await a.owner(); });
after(stopAll);

test('written here, for a group: it is there for a device that has not come yet, and one switch sets them all', async () => {
  await put('controls', { to: ['light'], controls: [{ name: 'power', kind: 'state', type: 'switch', label: '電源' }, { name: 'level', kind: 'state', type: 'number', min: 0, max: 100, step: 10 }] });
  const one = await put('devices', { name: 'lamp 1', tags: ['light'] });
  assert.deepEqual(await controls(one.id), ['level place', 'power place'], 'before it ever spoke');
  const wanted = { one: null, two: null }, first = new Device(`${a.ws}/${one.key}`).onDesired((w) => { wanted.one = w; }).start();
  await put('desired', { to: ['light'], set: { power: true } });
  const two = await put('devices', { name: 'lamp 2', tags: ['light'] }), second = new Device(`${a.base}/${two.key}`).onDesired((w) => { wanted.two = w; }).start();
  assert.ok(await until(() => wanted.one?.power === true && wanted.two?.power === true), JSON.stringify(wanted)); first.stop(); second.stop();
  assert.deepEqual(await controls(two.id), ['level place', 'power place']);
  assert.deepEqual((await get(`devices/${(await put('devices', { name: 'pump' })).id}`)).controls, [], 'not for the others');
  for (const bad of [[{ name: 'x' }], [{ name: 'x', kind: 'state', type: 'colour' }], [{ name: 'bad name', kind: 'command' }], [{ name: 'x', kind: 'state', type: 'select' }], 'power', Array(41).fill({ name: 'x', kind: 'command' })]) assert.equal((await a.call(`${at}/controls`, { to: 'all', controls: bad })).status, 400, JSON.stringify(bad).slice(0, 60));
});

for (const [road, base] of [['connected', () => a.ws], ['visits', () => a.base]]) {
  test(`${road}: the device says what it can do, a press is carried out once, and the answer is waited for`, async () => {
    const made = await put('devices', { name: `valve ${road}` }); await put('desired', { to: made.id, set: { every: 1 } });
    const ran = [], device = new Device(`${base()}/${made.key}`).can([{ name: 'open', kind: 'command', label: '開ける', args: [{ name: 'sec', type: 'number', min: 1, max: 10 }] }, { name: 'mode', kind: 'state', type: 'select', options: ['auto', 'hand'] }]).onCommand('open', (args) => { ran.push(args); return `opened ${args.sec}`; }).start();
    assert.ok(await until(async () => (await controls(made.id)).length === 2)); assert.deepEqual(await controls(made.id), ['mode device', 'open device']);
    const shown = (await get(`devices/${made.id}`)).controls.find((c) => c.name === 'open'); assert.deepEqual([shown.label, shown.args], ['開ける', [{ name: 'sec', type: 'number', min: 1, max: 10 }]]);
    await sleep(1500); // it has taken its pace by now
    const times = []; for (const sec of [2, 3, 4]) { const r = await press(made.id, 'open', { sec }); assert.equal(r.result, `opened ${sec}`); times.push(r.ms); }
    device.stop(); assert.deepEqual(ran, [{ sec: 2 }, { sec: 3 }, { sec: 4 }]);
    console.log(`  waited for the answer (${road}): ${times.join(', ')} ms`);
  });
}

test('what it can do changes with what it is like; a press from a screen that is behind is turned down, with the reason', async () => {
  const made = await put('devices', { name: 'editor' }); await put('desired', { to: made.id, set: { every: 1 } });
  let changes = 2; const both = [{ name: 'pull', kind: 'command', part: 'repo-a' }, { name: 'commit', kind: 'command', part: 'repo-a', args: [{ name: 'message', type: 'text' }] }, { name: 'pull', kind: 'command', part: 'repo-b' }];
  const device = new Device(`${a.ws}/${made.key}`).state({ 'repo-a.branch': 'main', 'repo-a.changes': changes }).can(both).onCommand('pull', () => ({ ok: true }))
    .onCommand('commit', (args) => { if (!changes) return { ok: false, why: 'nothing to commit' }; changes = 0; device.state({ 'repo-a.changes': 0 }).can(both.filter((c) => c.name !== 'commit')); return { ok: true, message: args.message }; }).start();
  assert.ok(await until(async () => (await controls(made.id)).length === 3)); assert.deepEqual(await controls(made.id), ['repo-a/commit device', 'repo-a/pull device', 'repo-b/pull device'], 'the same name in two parts is two things');
  assert.deepEqual((await press(made.id, 'commit', { message: 'fix' })).result, { ok: true, message: 'fix' });
  assert.ok(await until(async () => (await controls(made.id)).length === 2), 'it said again what it can do'); assert.equal((await get(`devices/${made.id}`)).state['repo-a.changes'], 0);
  assert.deepEqual((await press(made.id, 'commit', { message: 'again' })).result, { ok: false, why: 'nothing to commit' }, 'the screen had not caught up');
  // People put their own words over what the device says, for this one device; the rest stays the device's.
  await put('controls', { to: made.id, controls: [{ name: 'pull', kind: 'command', part: 'repo-a', label: '取り込む', confirm: true }] });
  const now = (await get(`devices/${made.id}`)).controls; device.stop();
  assert.deepEqual(now.map((c) => [c.part, c.name, c.from, c.label ?? null, c.confirm ?? false]), [['repo-a', 'pull', 'place', '取り込む', true], ['repo-b', 'pull', 'device', null, false]]);
  // What a device says is text and nothing else, and only so much of it.
  assert.equal((await say(`${a.base}/${made.key}`, { can: [{ name: 'x', kind: 'command', label: '<img src=x onerror=alert(1)>', html: '<b>', run: 'alert(1)' }] })).status, 200);
  assert.deepEqual((await get(`devices/${made.id}`)).controls.find((c) => c.name === 'x'), { name: 'x', kind: 'command', label: '<img src=x onerror=alert(1)>', from: 'device' }, 'kept as text; what is not known is dropped');
  await say(`${a.base}/${made.key}`, { can: Array(41).fill({ name: 'y', kind: 'command' }) }); assert.ok(!(await controls(made.id)).some((c) => c.startsWith('y ')), 'too many: left as it was');
});

test('devices that only say a name: operated in the same way; what whoever holds the shared URL can and cannot do', async () => {
  await put('controls', { to: ['git'], controls: [{ name: 'pull', kind: 'command' }] });
  const j = await put('joining', { many: 5, hours: null, mode: 'name', tags: ['git'] }), shared = `${a.base}/${j.key}`, log = [];
  const real = new Device(`${a.ws}/${j.key}/pc1:repo-a`, { log: (...x) => log.push(x.join(' ')) }).onCommand('pull', () => 'pulled').state({ branch: 'main' }).start();
  assert.ok(await until(async () => (await listed('pc1:repo-a'))[0]?.state?.branch === 'main'));
  const [one] = await listed('pc1:repo-a');
  assert.deepEqual(await controls(one.id), ['pull place'], 'what was written for the tag is there as soon as the name is');
  assert.equal((await press(one.id, 'pull')).result, 'pulled');
  // One machine comes in as several devices, one for each of its repositories: rows of their own, room used for each.
  for (const name of ['pc1:repo-b', 'pc2:repo-a']) assert.equal((await say(`${shared}/${name}`, { state: { branch: 'dev' } })).status, 200);
  assert.deepEqual([(await get('devices')).devices.filter((d) => d.entry === j.id).length, (await get('joining')).keys.find((k) => k.id === j.id).left], [3, 2]);
  const other = (await listed('pc2:repo-a'))[0];

  // Whoever holds the shared URL: reads what the device is told, and answers in its place.
  real.stop(); await sleep(300);
  const sent = await put('commands', { to: one.id, name: 'pull', args: { token: 'not-for-others' } });
  const read = await say(`${shared}/pc1:repo-a`, {});
  assert.deepEqual(read.data.commands?.map((c) => [c.id, c.args]), [[sent.id, { token: 'not-for-others' }]], 'the instruction and what is in it can be read');
  await say(`${shared}/pc1:repo-a`, { done: [{ id: sent.id, result: 'pulled' }], state: { branch: 'made-up' } });
  const fooled = await get(`devices/${one.id}`); assert.deepEqual([fooled.commands.find((c) => c.id === sent.id).result, fooled.state.branch], ['"pulled"', 'made-up'], 'an answer and a State that are not the device\'s');
  // ... cuts the real one off by connecting under its name ...
  const again = new Device(`${a.ws}/${j.key}/pc1:repo-a`, { log: (...x) => log.push(x.join(' ')) }).start(); assert.ok(await until(() => log.length > 0 || true));
  const thief = new Device(`${a.ws}/${j.key}/pc1:repo-a`).start();
  assert.ok(await until(() => log.some((l) => l.startsWith('line dropped 4000'))), log.join(' | ')); thief.stop(); again.stop();
  // ... but cannot tell any device to do anything: that road only carries what a device says.
  await say(`${shared}/pc1:repo-a`, { commands: [{ to: other.id, name: 'pull' }], desired: { power: true }, to: other.id, name: 'pull', controls: [{ name: 'z', kind: 'command' }] });
  const untouched = await get(`devices/${other.id}`); assert.deepEqual([untouched.commands, untouched.desired, await controls(other.id)], [[], {}, ['pull place']]);
  for (const path of ['commands', 'desired', 'devices', 'controls']) assert.equal((await fetch(`${shared}/${path}`)).status, 404, path);
});

test('a name-only device as the start of a Workflow: whoever holds the shared URL moves another device through it', async () => {
  const bell = await put('devices', { name: 'bell' }), rang = [], device = new Device(`${a.ws}/${bell.key}`).onCommand('ring', () => { rang.push(1); return 'rang'; }).start();
  const j = await put('joining', { many: 1, hours: null, mode: 'name' }), shared = `${a.base}/${j.key}`;
  assert.equal((await say(`${shared}/button`, { state: { fw: '1' } })).status, 200);
  const [button] = await listed('button');
  await put('flows', { name: 'ring on press', when: { of: button.id, event: 'press' }, steps: [{ command: { to: bell.id, name: 'ring' } }] });
  await sleep(500); assert.equal(rang.length, 0);
  assert.equal((await say(`${shared}/button`, { events: [{ type: 'press', id: 1 }] })).status, 200); // not the button: anyone with the shared URL
  assert.ok(await until(() => rang.length === 1), 'the bell rang'); device.stop();
  // A mark "only by hand" on the bell's Command keeps a Workflow from it, whoever started the Workflow.
  await put('guards', { to: bell.id, name: 'ring', on: true });
  const again = new Device(`${a.ws}/${bell.key}`).onCommand('ring', () => { rang.push(2); return 'rang'; }).start();
  await say(`${shared}/button`, { events: [{ type: 'press', id: 2 }] }); await sleep(2500); again.stop();
  assert.equal(rang.length, 1, 'not rung again');
});
