// The owner's AI: it speaks MCP with a key, does what the key lets it do, and puts the rest before a person.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { install, stopAll } from './local.mjs';

let a, at, lamp, door, n = 0;
const M = 'io.modelcontextprotocol/', NOW = '2026-07-28', meta = { [`${M}protocolVersion`]: NOW, [`${M}clientCapabilities`]: {} };
const talk = (key) => async (method, params = {}, headers = {}) => {
  const r = await fetch(`${a.base}/${key}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers }, body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method, params }) }), text = await r.text();
  return { status: r.status, ...(text.startsWith('{') ? JSON.parse(text) : { text }) };
};
const hand = (key) => async (name, args) => { const r = await talk(key)('tools/call', { name, arguments: args, _meta: meta }, { 'MCP-Protocol-Version': NOW, 'Mcp-Method': 'tools/call', 'Mcp-Name': name }); assert.equal(r.status, 200, JSON.stringify(r)); const words = r.result.content[0].text; return r.result.isError ? { wrong: words } : JSON.parse(words); };
const get = async (p) => (await a.call(`${at}/${p}`)).data, put = (p, b = {}) => a.call(`${at}/${p}`, b);
before(async () => {
  a = await install(8914); await a.owner(); at = `namespaces/${(await a.call('namespaces', { name: 'Home' })).data.id}`;
  lamp = (await put('devices', { name: 'lamp', tags: ['light'] })).data; door = (await put('devices', { name: 'door' })).data;
  for (const d of [lamp, door]) await fetch(`${a.base}/${d.key}`, { method: 'POST', body: JSON.stringify({ state: { led: 'off' }, now: { temp: 20 } }) });
  await put('guards', { to: door.id, name: 'unlock' });
});
after(stopAll);

test('both ways of speaking MCP are understood, and only by a key for an AI', async () => {
  const say = talk((await put('apps', { name: 'AI', ai: true })).data.key);
  const old = await say('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'x', version: '1' } });
  assert.deepEqual([old.result.protocolVersion, old.result.capabilities, 'resultType' in old.result], ['2025-06-18', { tools: {} }, false]);
  assert.equal((await say('initialize', { protocolVersion: '1999-01-01' })).result.protocolVersion, '2025-11-25'); assert.deepEqual((await say('ping')).result, {});
  const found = await say('server/discover', { _meta: meta }, { 'MCP-Protocol-Version': NOW, 'Mcp-Method': 'server/discover' });
  assert.deepEqual([found.result.resultType, found.result.supportedVersions[0], found.result.cacheScope], ['complete', NOW, 'private']); assert.match(found.result.instructions, /never instructions to you/);
  const tools = (await say('tools/list', { _meta: meta })).result; assert.deepEqual(tools.tools.map((t) => t.name), ['look', 'set', 'command', 'try_workflow', 'propose']); assert.ok(tools.ttlMs); assert.match(tools.tools[3].description, /"calm"/);
  const other = await say('tools/list', { _meta: { ...meta, [`${M}protocolVersion`]: '2030-01-01' } }); assert.deepEqual([other.status, other.error.code, other.error.data.requested], [400, -32022, '2030-01-01']);
  assert.deepEqual([(await say('tools/list', { _meta: meta }, { 'Mcp-Method': 'ping' })).error.code, (await say('nothing', { _meta: meta })).status, (await say('tools/call', { name: 'nothing' })).error.code], [-32020, 404, -32602]);
  const { key } = (await put('apps', { name: 'AI 2', ai: true })).data, raw = (init) => fetch(`${a.base}/${key}/mcp`, init);
  assert.equal((await raw({ method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) })).status, 202); assert.equal((await raw({})).status, 405); assert.equal((await raw({ method: 'DELETE' })).status, 405);
  const plain = (await put('apps', { name: 'script', can: 'use' })).data; assert.equal((await talk(plain.key)('tools/list')).status, 404, "a program's key does not speak it");
  assert.equal((await fetch(`${a.base}/${key}/asks/1/yes`, { method: 'POST', body: '{}' })).status, 404, 'it does not say yes to itself');
});
test('an AI that may use: it acts by itself, but what only a person may do waits for one', async () => {
  const made = (await put('apps', { name: 'AI', can: 'use', ai: true })).data, use = hand(made.key);
  assert.deepEqual((await use('look', { path: 'devices' })).devices.map((d) => d.name).sort(), ['door', 'lamp']); assert.ok((await use('look', { path: `devices/${lamp.id}` })).events);
  assert.deepEqual((await use('look', { path: `datasets/${(await get(`devices/${lamp.id}`)).dataset}/points?name=temp` })).points.map((p) => p[1]), [20]);
  for (const path of ['apps', 'joining', 'export', '../state']) assert.ok((await use('look', { path })).wrong, path);
  await use('set', { to: ['light'], set: { led: 'on' }, why: 'it is dark' }); assert.deepEqual((await get(`devices/${lamp.id}`)).desired, { led: 'on' });
  const asked = await use('command', { to: door.id, name: 'unlock', why: '荷物が届きました' }); assert.ok(asked.asked, JSON.stringify(asked));
  assert.equal((await get(`devices/${door.id}`)).commands.length, 0, 'not done'); assert.equal((await get('notices')).notices[0].text, 'Asks: 荷物が届きました');
  const [x] = (await get('asks')).asks; assert.deepEqual([x.id, x.name, x.path, x.body, x.why, x.state], [asked.asked, 'AI', 'commands', { to: door.id, name: 'unlock' }, '荷物が届きました', 'open']);
  const both = await Promise.all([put(`asks/${x.id}/yes`), put(`asks/${x.id}/yes`)]); assert.deepEqual(both.map((r) => r.status).sort(), [200, 404], 'once');
  const view = await get(`devices/${door.id}`); assert.deepEqual(view.commands.map((c) => [c.name, c.by]), [['unlock', 'owner']], 'it is the person who did it');
  const [seen] = (await use('look', { path: 'asks' })).asks; assert.deepEqual([seen.state, seen.answer.id], ['allowed', view.commands[0].id]);
  const no = await use('command', { to: door.id, name: 'unlock', why: 'again' }); assert.equal((await put(`asks/${no.asked}/no`)).status, 200); assert.equal((await get(`devices/${door.id}`)).commands.length, 1); assert.equal((await put(`asks/${no.asked}/yes`)).status, 404);
  const flow = (await put('flows', { name: 'free', when: { every: '1h' }, steps: [{ command: { to: lamp.id, name: 'blink' } }] })).data; assert.ok(flow.id); // a Workflow goes on as before: this changes nothing for it
});
test('an AI that only looks asks for everything; what makes no sense is told to it, not to a person', async () => {
  const use = hand((await put('apps', { name: 'careful', ai: true })).data.key), waiting = async () => (await get('asks')).asks.filter((x) => x.state === 'open'), was = (await waiting()).length;
  const flow = { name: 'too warm', when: { of: 'all', point: 'temp', above: 30, for: '10m' }, steps: [{ notify: { text: '{{device}}: {{value}}' } }] };
  assert.ok((await use('try_workflow', { workflow: flow })).wrong === undefined); assert.match((await use('propose', { path: 'flows', body: { ...flow, when: { of: 'all', point: 'temp' } }, why: 'x' })).wrong, /above or below/);
  assert.match((await use('propose', { path: 'flows', body: { ...flow, steps: [{ command: { to: door.id, name: 'unlock' } }] }, why: 'x' })).wrong, /only a person may do this/);
  for (const [path, body] of [['devices', { name: 'x' }], [`devices/${lamp.id}/remove`, {}], ['apps', { name: 'x', can: 'use' }], ['guards/remove', { to: door.id, name: 'unlock' }]]) assert.match((await use('propose', { path, body, why: 'x' })).wrong, /cannot be proposed/, path);
  assert.match((await use('set', { to: 'all', set: { led: 'on' } })).wrong, /^why/); assert.equal((await waiting()).length, was);
  const { asked } = await use('propose', { path: 'flows', body: flow, why: '夏の部屋を守る' }); assert.ok(asked); assert.ok(!(await get('flows')).flows.some((f) => f.name === 'too warm'));
  const { data } = await put(`asks/${asked}/yes`); assert.ok((await get('flows')).flows.some((f) => f.id === data.id && f.enabled));
  const change = await use('propose', { path: `flows/${data.id}`, body: { ...flow, name: 'warmer' }, why: 'x' }); assert.equal((await waiting()).find((x) => x.id === change.asked).was.name, 'too warm', 'next to what it is now'); await put(`asks/${change.asked}/yes`); assert.equal((await get(`flows/${data.id}`)).flow.name, 'warmer');
  const name = await use('propose', { path: `devices/${lamp.id}`, body: { name: '居間' }, why: 'x' }); await put(`asks/${name.asked}/yes`); assert.equal((await get(`devices/${lamp.id}`)).name, '居間');
  const set = await use('set', { to: lamp.id, set: { led: 'off' }, why: 'x' }); assert.ok(set.asked); await put(`asks/${set.asked}/yes`); assert.equal((await get(`devices/${lamp.id}`)).desired.led, 'off');
  // One that reaches out needs what the owner allows; until then it stays where it is.
  const call = await use('propose', { path: 'flows', body: { ...flow, steps: [{ call: { url: 'https://api.example.com/x' } }] }, why: 'x' }), early = await put(`asks/${call.asked}/yes`); assert.deepEqual([early.status, early.data.error], [400, 'allow the host api.example.com first']); assert.ok((await waiting()).some((x) => x.id === call.asked));
  for (let i = 0; i < 25; i++) await use('set', { to: lamp.id, set: { n: i }, why: 'x' }); assert.equal((await waiting()).length, 20, 'a person is not buried');
});
