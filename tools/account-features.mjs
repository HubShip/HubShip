// The product's features on a real Cloudflare account: what lasts, a silence and a Schedule (all by one alarm), a
// notice, a group, a call to another service, an app's key, joining, a file for a device,
// values across a sleep, a signed Webhook, an AI that asks, and a device that goes to another place. One worker
// under a random name, about two hundred requests, removed at the end (test/stage.mjs does the placing and the removing).
//
//   node tools/account-features.mjs --account
import { spawn } from 'node:child_process';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

if (!process.argv.includes('--account')) { console.error('This deploys to the Cloudflare account this machine is logged in to. Run it with --account.'); process.exit(2); }
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const stage = spawn(process.execPath, [join(root, 'test', 'stage.mjs'), 'account'], { cwd: root, stdio: ['pipe', 'pipe', 'inherit'] });
const lines = createInterface({ input: stage.stdout })[Symbol.asyncIterator]();
const next = async () => JSON.parse((await lines.next()).value ?? '{}');
const ask = (line) => { stage.stdin.write(JSON.stringify(line) + '\n'); return next(); };
const call = (path, body) => ask({ path, ...(body === undefined ? {} : { body }) });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const started = Date.now();
const note = (what, detail) => console.log(`${String(Math.round((Date.now() - started) / 100) / 10).padStart(6)}s  ${what}  ${JSON.stringify(detail ?? {})}`);
const until = async (check, seconds) => { for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(1000)) { const v = await check(); if (v) return v; } return null; };

let failed = false;
const expect = (what, ok, detail) => { note(`${ok ? 'ok  ' : 'FAIL'} ${what}`, detail); if (!ok) failed = true; };
try {
  const ready = await next();
  if (!ready.ready) throw new Error('the product did not start on the account');
  note('placed', {});
  const base = ready.http;
  // In the first moments after a first deploy, some machines do not have all of it yet, and know no key: asked again.
  let early = 0;
  const say = async (key, body) => { for (let i = 0; ; i++) { const text = await (await fetch(`${base}/${key}`, { method: 'POST', body: JSON.stringify(body) })).text(); try { return JSON.parse(text); } catch (e) { if (i >= 30) throw e; early++; await sleep(1000); } } };

  // A Namespace of its own, two devices in it, and a key for a program that only looks.
  const room = `namespaces/${(await call('namespaces', { name: 'Room' })).data.id}`, here = (path, body) => call(`${room}/${path}`, body);
  const door = (await here('devices', { name: 'door', silence: 30 })).data, bell = (await here('devices', { name: 'bell', tags: ['bells'] })).data;
  const app = (await here('apps', { name: 'display' })).data;
  await say(door.key, { state: { door: 'closed' }, now: { temp: 20 } });

  // A Workflow for something that lasts (an alarm), that tells, and acts on a group.
  const flow = { name: 'door open', when: { of: door.id, state: 'door', is: 'open', for: '5s' }, steps: [
    { notify: { text: '{{device}} is still {{state.door}}' } }, { desired: { to: ['bells'], set: { ring: true } } },
  ], after: [{ desired: { to: ['bells'], set: { ring: false } } }] };
  const before = (await here('flows/try', flow)).data;
  expect('tried against the past: it would not have started yet', before.count === 0, before);
  const made = await here('flows', flow), runs = async (id) => (await here(`flows/${id}`)).data.runs;
  expect('the Workflow is saved', made.status === 200, { status: made.status });
  const opened = Date.now();
  await say(door.key, { state: { door: 'open' } });
  const run = await until(async () => (await runs(made.data.id)).find((r) => r.status === 'complete'), 40);
  expect('it lasted, by the alarm, and the run finished', Boolean(run), { seconds: Math.round((Date.now() - opened) / 100) / 10, steps: run?.trace.map((t) => t.what) });
  const notice = (await here('notices')).data.notices[0];
  expect('the notice is there, and in no other Namespace', notice?.text === 'door is still open' && !(await call('namespaces/main/notices')).data.notices.length, { text: notice?.text });
  expect('the group is asked to ring', (await say(bell.key, {})).desired?.ring === true, {});
  await say(door.key, { state: { door: 'closed' } });
  expect('it is over: no longer', await until(async () => (await say(bell.key, {})).desired?.ring === false, 20) === true, {});
  const after = (await here('flows/try', flow)).data;
  expect('tried against the past again: what it did is what it would have done', after.count === 1 && after.starts[0].over > after.starts[0].at, after);

  // What waits in a connection only is not lost when the Object sleeps in between.
  const ws = new WebSocket(`${base.replace('https:', 'wss:')}/${bell.key}`), answers = [];
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; ws.onmessage = (e) => answers.push(JSON.parse(e.data)); });
  for (let n = 1; n <= 3; n++) { ws.send(JSON.stringify({ msg: n, boot: 1, n, have: 1, rows: { temp: [20 + n] } })); await sleep(n < 3 ? 12_000 : 1000); }
  const dataset = (await here(`devices/${bell.id}`)).data.dataset, points = (await here(`datasets/${dataset}/points?name=temp`)).data.points.map((x) => x[1]);
  expect('values said twelve seconds apart are all there', points.join() === '21,22,23' && answers.at(-1).ack === 3, { points, last: answers.at(-1) });

  // A Schedule (in UTC here), and a call to another service (example.com is kept for such tests).
  const minute = Math.ceil((Date.now() + 15_000) / 60_000) * 60_000, at = new Date(minute).toISOString().slice(11, 16);
  const timed = await here('flows', { name: 'at a time', when: { at }, steps: [{ notify: { text: 'it is {{time}}' } }] });
  await call('hosts', { host: 'example.com' });
  const calls = await here('flows', { name: 'outside', when: { of: bell.id, event: 'outside' }, steps: [{ call: { url: 'https://example.com/', method: 'GET' } }] });
  ws.send(JSON.stringify({ msg: 4, events: [{ type: 'outside', id: 1 }] }));
  const out = await until(async () => (await runs(calls.data.id)).find((r) => r.status !== 'out'), 20);
  expect('a Workflow calls another service', out?.status === 'complete', { what: out?.trace.at(-1)?.what });
  ws.close();

  // The app's key, from outside.
  const listed = await fetch(`${base}/${app.key}/devices`), names = listed.ok ? (await listed.json()).devices.map((d) => d.name) : [];
  expect('the app key looks at its Namespace', listed.status === 200 && names.join() === 'door,bell' && listed.headers.get('Access-Control-Allow-Origin') === '*', { status: listed.status, names });
  expect('the app key cannot act', (await fetch(`${base}/${app.key}/desired`, { method: 'POST', body: JSON.stringify({ to: 'all', set: { ring: true } }) })).status === 403, {});

  // Many that join by themselves.
  const join = (await here('joining', { many: 1, hours: 1, tags: ['new'] })).data, one = await say(join.key, { chip: 'aa', name: 'by itself' });
  expect('one joins by itself, and then the key is used up', (await say(one.key, {})).every === 60 && (await fetch(`${base}/${join.key}`, { method: 'POST', body: '{"chip":"bb"}' })).status === 404, {});

  // Something outside that signs what it says, together with the time.
  const secret = randomBytes(16).toString('hex'); await call('secrets', { name: 'signs', value: secret });
  const hook = (await here('flows', { name: 'signed', when: { hook: true, take: { n: 'n' }, signed: { secret: 'signs', by: 'slack' } }, steps: [{ notify: { text: 'signed {{data.n}}' } }] })).data.id, hooked = (await here(`flows/${hook}/key`, {})).data.key;
  const send = (n, late, wrong) => { const t = Math.floor(Date.now() / 1000) - late, text = JSON.stringify({ n }); return fetch(`${base}/${hooked}`, { method: 'POST', body: text, headers: { 'X-Slack-Request-Timestamp': String(t), 'X-Slack-Signature': `v0=${createHmac('sha256', wrong ?? secret).update(`v0:${t}:${text}`).digest('hex')}` } }); };
  await send(1, 900); await send(2, 0, 'not it'); await send(3, 0);
  const signed = await until(async () => { const l = (await here('notices')).data.notices.map((n) => n.text).filter((x) => x.startsWith('signed')); return l.length ? l : null; }, 20);
  expect('a signed Webhook is taken; an old one and a false one are not', signed?.join() === 'signed 3', { signed });

  // The owner's AI: what only a person may do waits for one.
  const ai = (await here('apps', { name: 'AI', can: 'use', ai: true })).data, version = '2026-07-28', M = 'io.modelcontextprotocol/';
  const mcp = async (method, params) => { const x = await fetch(`${base}/${ai.key}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': version, 'Mcp-Method': method }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: { ...params, _meta: { [`${M}protocolVersion`]: version, [`${M}clientCapabilities`]: {} } } }) }); return (await x.json()).result; };
  const tool = async (name, args) => JSON.parse((await mcp('tools/call', { name, arguments: args })).content[0].text);
  await here('guards', { to: bell.id, name: 'unlock' });
  const tools = (await mcp('tools/list', {})).tools.length, asked = await tool('command', { to: bell.id, name: 'unlock', why: 'someone is at the door' }), early1 = (await here(`devices/${bell.id}`)).data.commands.length;
  const yes = await here(`asks/${asked.asked}/yes`, {}), then = (await here(`devices/${bell.id}`)).data.commands;
  expect('an AI asks, and it is done when a person says yes', tools === 5 && early1 === 0 && yes.status === 200 && then[0]?.name === 'unlock' && then[0].by === 'owner', { tools, asked: asked.asked, status: yes.status });

  // A device goes to another Namespace while it is connected, with the key and the address it has.
  const barn = (await call('namespaces', { name: 'Barn' })).data.id, cart = (await here('devices', { name: 'cart' })).data, url = `${base.replace('https:', 'wss:')}/${cart.key}`;
  const line = () => new Promise((resolve, reject) => { const w = new WebSocket(url), l = { w, got: [], closed: null }; w.onmessage = (e) => l.got.push(JSON.parse(e.data)); w.onclose = (e) => { l.closed = e.code; }; w.onerror = () => reject(new Error('no line')); w.onopen = () => resolve(l); });
  const first = await line(); first.w.send(JSON.stringify({ msg: 1, boot: 7, n: 1, have: 1, rows: { load: [1] }, state: { lid: 'shut' } })); await until(async () => first.got.length, 10);
  const moved = await here(`devices/${cart.id}/move`, { to: barn }); await until(async () => first.closed, 10);
  const second = await line(); second.w.send(JSON.stringify({ msg: 1, boot: 7, n: 1, have: 1, rows: { ago: [1, 0], load: [1, 2] } })); await until(async () => second.got.some((m) => m.ack), 10); second.w.close();
  const there = (await call(`namespaces/${barn}/devices/${moved.data.id}`)).data, load = (await call(`namespaces/${barn}/datasets/${there.dataset}/points?name=load`)).data.points.map((x) => x[1]);
  expect('a connected device goes to another place, and goes on there', moved.status === 200 && first.closed === 4003 && there.state.lid === 'shut' && load.join() === '2', { status: moved.status, closed: first.closed, load, ack: second.got.find((m) => m.ack)?.ack });

  // A file as large as a board's program, taken in both ways. It runs while the others wait.
  const filing = (async () => {
    const bytes = randomBytes(1_100_000), md5 = (b) => createHash('md5').update(b).digest('hex'), took = (t) => Math.round((Date.now() - t) / 100) / 10;
    let t = Date.now();
    const file = await ask({ path: `${room}/files?name=program.bin`, bytes: bytes.toString('base64') });
    expect('a file of 1.1 MB is put there, named after what is in it', file.data.id === `x${md5(bytes)}`, { status: file.status, seconds: took(t) });
    const url = `${base}/${bell.key}/${file.data.id}`; t = Date.now();
    const whole = Buffer.from(await (await fetch(url)).arrayBuffer());
    expect('a device takes all of it with a GET', whole.equals(bytes), { bytes: whole.length, seconds: took(t) });
    const rest = await fetch(url, { headers: { Range: 'bytes=700001-' } }), end = Buffer.from(await rest.arrayBuffer());
    expect('and only the rest of it', rest.status === 206 && end.equals(bytes.subarray(700_001)), { status: rest.status, range: rest.headers.get('Content-Range') });
    const line = new WebSocket(`${base.replace('https:', 'wss:')}/${bell.key}`), got = Buffer.alloc(bytes.length);
    await new Promise((resolve, reject) => { line.onopen = resolve; line.onerror = reject; }); t = Date.now();
    let at = 0, asked = 0;
    const want = () => { asked++; line.send(JSON.stringify({ want: { file: file.data.id, from: at, size: 8000, parts: 16 } })); };
    await new Promise((resolve, reject) => {
      const late = setTimeout(() => reject(new Error(`the parts stopped at ${at}`)), 60_000);
      let left; const more = () => { left = 16; want(); };
      line.onmessage = (e) => { const { part } = JSON.parse(e.data); if (!part) return; if (part.gone || part.from !== at) return reject(new Error(`a part out of place: ${part.from} at ${at}`));
        at += Buffer.from(part.data, 'base64').copy(got, at); left--; if (at >= bytes.length) { clearTimeout(late); resolve(); } else if (!left) more(); };
      line.onclose = () => reject(new Error('the line closed')); more();
    });
    expect('and part by part on an open line', got.equals(bytes), { asked, seconds: took(t) });
    line.onclose = null; line.close();
  })();
  filing.catch(() => {}); // it is awaited below

  // A device that falls silent, and the Schedule: both by the one alarm.
  const quiet = Date.now(), offline = await until(async () => { const v = (await here(`devices/${door.id}`)).data; return v.online ? null : v; }, 60);
  expect('the silent device is noticed', offline?.events[0]?.type === 'silent', { waited: Math.round((Date.now() - quiet) / 1000), event: offline?.events[0] });
  const ran = await until(async () => (await runs(timed.data.id))[0], 80);
  expect('the Schedule started a run', ran?.status === 'complete', { askedFor: at, secondsLate: ran ? Math.round((ran.started - minute / 1000) * 10) / 10 : null });

  await filing;
  note('answers from a machine that was not ready', { times: early });
  // What the hub counted of the day by itself, to be laid next to the numbers of the dashboard.
  note('counted by the hub itself', (await call('budget')).data.used);
  // One place out.
  const all = (await here('export')).data;
  expect('everything of one place comes out', typeof all === 'string' && all.trim().split('\n').at(-1).includes('"end":true'), { lines: String(all).split('\n').length });
} catch (e) { note('FAIL (stopped)', { error: String(e.message).slice(0, 300) }); failed = true; } finally {
  stage.stdin.end();
  await new Promise((r) => stage.on('exit', r));
  note('removed', { stageExit: stage.exitCode });
  process.exit(failed || stage.exitCode ? 1 : 0);
}
