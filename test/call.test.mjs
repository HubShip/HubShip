// A Workflow reaching out: another service or a program of the owner's own, with a kept Secret, only to hosts
// the owner allowed. The other side is a server in this test.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { install, sleep, stopAll, until } from './local.mjs';

let a, other, host, answers = [];
const got = [];
before(async () => {
  a = await install(8881);
  await a.owner();
  other = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => { got.push({ method: req.method, url: req.url, headers: req.headers, body }); const how = answers.shift() ?? 200, says = typeof how === 'string' ? how : null; res.writeHead(says ? 200 : how, { Connection: 'close' }).end(says ?? 'ok'); });
  });
  await new Promise((r) => other.listen(0, '127.0.0.1', r));
  host = `127.0.0.1:${other.address().port}`;
});
after(() => { other.close(); stopAll(); });

const flowOf = (extra = {}) => ({ name: 'plug', when: { hook: true }, steps: [{ call: { url: `http://${host}/v1/plug/on`, headers: { Authorization: 'Bearer {{secret.plug_token}}' }, body: { power: 'on' }, ...extra } }, { notify: { text: 'done' } }] });
const start = async (id, n) => { const { key } = (await a.call(`namespaces/main/flows/${id}/key`, {})).data; await fetch(`${a.base}/${key}`, { method: 'POST', body: JSON.stringify({ id: n }) }); await until(async () => { const r = await run(id); return r.status !== 'out' || r.trace.length > 0; }); return key; };
const run = async (id) => (await a.call(`namespaces/main/flows/${id}`)).data.runs[0];

test('a Workflow may call only what the owner allowed, with Secrets that are there', async () => {
  assert.deepEqual((await a.call('namespaces/main/flows', flowOf())).data, { error: `allow the host ${host} first` });
  for (const bad of ['10.0.0.1', 'localhost', 'https://example.com', 'example', new URL(a.base).host]) assert.equal((await a.call('hosts', { host: bad })).status, 400, bad);
  assert.equal((await a.call('hosts', { host })).status, 200);
  assert.deepEqual((await a.call('namespaces/main/flows', flowOf())).data, { error: 'there is no Secret named plug_token' });
  assert.equal((await a.call('secrets', { name: 'plug_token', value: 'tok-12345' })).status, 200);
  const listed = (await a.call('secrets')).data;
  assert.deepEqual([listed.secrets.map((s) => s.name), listed.hosts.map((h) => h.host)], [['plug_token'], [host]]);
  assert.ok(!JSON.stringify(listed).includes('tok-12345'), 'a Secret is never shown again');
  for (const bad of [{ url: 'ftp://x/y' }, { url: 'https://user:pw@example.com/' }, { method: 'TRACE' }, { headers: { 'X-A': 'a\r\nX-B: b' } }]) assert.equal((await a.call('namespaces/main/flows', flowOf(bad))).status, 400, JSON.stringify(bad));
});

let id;
test('the call goes out with the Secret put in, and says which Step it is', async () => {
  id = (await a.call('namespaces/main/flows', flowOf())).data.id;
  await start(id, 1);
  assert.equal(got.length, 1);
  assert.deepEqual([got[0].method, got[0].url, got[0].headers.authorization, got[0].body, got[0].headers['content-type']], ['POST', '/v1/plug/on', 'Bearer tok-12345', '{"power":"on"}', 'application/json']);
  assert.match(got[0].headers['idempotency-key'], /^f[\w-]{11} hook 1 steps\.1 call$/);
  const r = await run(id);
  assert.deepEqual([r.status, r.trace.map((t) => t.what)], ['complete', ['answered 200', 'told']]);
  const everything = JSON.stringify((await a.call(`namespaces/main/flows/${id}`)).data) + (await a.call('export')).data + JSON.stringify((await a.call('state')).data);
  assert.ok(!everything.includes('tok-12345'), 'the Secret is in no view, no trace and no export');
  assert.ok((await a.call('export')).data.includes(host), 'the allowed hosts are in the export');
});

test('an answer that will not change stops the run; one that might is tried again', async () => {
  answers = [403];
  await start(id, 2);
  let r = await run(id);
  assert.deepEqual([r.status, r.trace.at(-1).what], ['failed', `${host} answered 403`]);
  answers = [503];
  await start(id, 3);
  r = await run(id);
  assert.equal(r.status, 'out');
  assert.match(got.at(-1).headers['idempotency-key'], / hook 3 steps\.1 call$/); assert.match(r.trace.at(-1).what, /503: again later/);
});

test('taking the host or the Secret away stops the calls', async () => {
  await a.call('secrets/remove', { name: 'plug_token' });
  const before = got.length;
  await start(id, 4);
  let r = await run(id);
  assert.deepEqual([r.status, r.trace.at(-1).what, got.length], ['failed', 'no such Secret: plug_token', before]);
  await a.call('secrets', { name: 'plug_token', value: 'tok-2' });
  await a.call('hosts/remove', { host });
  await start(id, 5);
  r = await run(id);
  assert.deepEqual([r.status, r.trace.at(-1).what, got.length], ['failed', `${host} is not an allowed host`, before]);
  await sleep(100);
});

test('the body carries what the Event carried; an odd Secret stays whole, and an Event cannot ask for one', async () => {
  await a.call('hosts', { host }); // the test before took it away
  await a.call('secrets', { name: 'odd', value: 'a"b$&c\\d' });
  const f = (await a.call('namespaces/main/flows', { name: 'body', when: { hook: true }, steps: [{ call: { url: `http://${host}/body`, body: { said: '{{data.word}} ({{name}})', list: ['{{data.n}}', 3], token: '{{secret.odd}}' } } }] })).data.id;
  const { key } = (await a.call(`namespaces/main/flows/${f}/key`, {})).data;
  const came = () => got.find((g) => g.url === '/body');
  await fetch(`${a.base}/${key}`, { method: 'POST', body: JSON.stringify({ id: 'x1', word: 'hi "you" {{secret.odd}}', n: 7 }) });
  for (let i = 0; i < 50 && !came(); i++) await sleep(100);
  assert.deepEqual(JSON.parse(came().body), { said: 'hi "you" { {secret.odd}} (body)', list: ['7', 3], token: 'a"b$&c\\d' });
});

test('a Secret may stand in the address, after the host: the settings hold only its name, and it never says where a call goes (a trial)', async () => {
  await a.call('secrets', { name: 'hook_path', value: 'T00/B00/x y?z#' }); await a.call('secrets', { name: 'elsewhere', value: '@elsewhere.example/x' });
  const make = async (url) => (await a.call('namespaces/main/flows', { name: 'to a hook', when: { hook: true }, steps: [{ call: { url, body: { text: 'hi' } } }] }));
  const f = (await make(`http://${host}/services/{{secret.hook_path}}?v=1`)).data.id; await start(f, 'u1');
  assert.ok(await until(async () => (await run(f)).status === 'complete'), JSON.stringify(await run(f)));
  assert.equal(got.at(-1).url, '/services/T00/B00/x%20y%3Fz%23?v=1', 'put in as part of the path: a slash stays, what would end the path does not');
  assert.ok(JSON.stringify((await a.call(`namespaces/main/flows/${f}`)).data).includes('{{secret.hook_path}}')); assert.ok(!JSON.stringify((await a.call(`namespaces/main/flows/${f}`)).data).includes('T00'), 'neither the settings nor the trace hold it');
  assert.equal((await make('http://{{secret.hook_path}}/x')).status, 400, 'not where the host stands');
  assert.equal((await make(`http://${host}/{{secret.nothing}}`)).data.error, 'there is no Secret named nothing');
  assert.equal((await make(`http://${host}{{secret.elsewhere}}`)).status, 400, 'nor right behind it ("http://host@elsewhere.example/x" would go elsewhere)'); assert.equal((await make(`http://{{secret.elsewhere}}@${host}/x`)).status, 400);
});
test('the judging is left to another program: what it answers decides how it goes on, and can be told', async () => {
  const flow = (keep, check) => ({ name: 'asked', when: { hook: true }, steps: [{ call: { url: `http://${host}/judge`, body: { n: '{{data.n}}' }, keep } }, { branch: { if: check, then: [{ notify: { text: 'yes: {{answer.why}} {{answer.none}}' } }], else: [{ notify: { text: 'no: {{answer.why}}' } }] } }] });
  for (const [keep, check] of [[{ ok: '' }, { answer: 'ok', is: true }], [{ ok: 'ok' }, { answer: 'ok' }], [{ ok: 'ok' }, { answer: 'ok', is: true, not: false }]]) assert.equal((await a.call('namespaces/main/flows', flow(keep, check))).status, 400);
  const f = (await a.call('namespaces/main/flows', flow({ ok: 'result.ok', why: 'result.reasons.0' }, { answer: 'ok', is: true }))).data.id, { key } = (await a.call(`namespaces/main/flows/${f}/key`, {})).data;
  const seen = [];
  for (const [i, says] of [JSON.stringify({ result: { ok: true, reasons: ['it is late {{secret.odd}}'] } }), JSON.stringify({ result: { ok: false, reasons: ['all well'] } }), 'not JSON', `{"result":{"ok":true},"much":"${'x'.repeat(300_000)}"}`].entries()) {
    answers = [says]; await fetch(`${a.base}/${key}`, { method: 'POST', body: JSON.stringify({ id: i, n: i }) });
    assert.ok(await until(async () => (await run(f)).status === 'complete' && (await a.call(`namespaces/main/flows/${f}`)).data.runs.length === i + 1));
    seen.push((await run(f)).trace.map((t) => t.what).slice(0, 2));
  }
  assert.deepEqual(seen, [['answered 200: {"ok":true,"why":"it is late {{secret.odd}}"}', "the answer's ok is true: then"], ['answered 200: {"ok":false,"why":"all well"}', "the answer's ok is false: else"], ['answered 200: {}', "the answer's ok is null: else"], ['answered 200: {}', "the answer's ok is null: else"]]);
  assert.deepEqual((await a.call('namespaces/main/notices')).data.notices.filter((n) => n.name === 'asked').map((n) => n.text).reverse(), ['yes: it is late {{secret.odd}} ?', 'no: all well', 'no: ?', 'no: ?'], 'what was answered is only text');
});

test('a service that signs what it sends: only what it really sent counts, once; the parts that were asked for are kept', async () => {
  const def = (signed, more = {}) => ({ name: 'pushed', when: { hook: true, take: { who: 'sender.login', file: 'commits.0.files.1', none: 'no.such' }, signed, ...more }, steps: [{ notify: { text: '{{data.who}}: {{data.file}} {{data.none}}' } }] });
  for (const bad of [{}, { secret: 'hub', header: 'X Y' }, { secret: 'hub', header: 'X-Sig', as: 'md5' }]) assert.equal((await a.call('namespaces/main/flows', def(bad))).status, 400, JSON.stringify(bad));
  assert.deepEqual((await a.call('namespaces/main/flows', def({ secret: 'hub', header: 'X-Sig' }))).data, { error: 'there is no Secret named hub' });
  await a.call('secrets', { name: 'hub', value: 'It\'s a Secret to Everybody' });
  const told = async () => (await a.call('namespaces/main/notices')).data.notices.filter((n) => n.name === 'pushed').map((n) => n.text);
  const body = JSON.stringify({ sender: { login: 'octo' }, commits: [{ files: ['a', 'b.txt'] }], much: '\u3042'.repeat(9000) }), mac = (text, as) => createHmac('sha256', "It's a Secret to Everybody").update(text).digest(as);
  // The two ways it is mostly written: GitHub's, and that of LINE and Shopify.
  let n = 0;
  for (const [signed, header] of [[{ secret: 'hub', header: 'X-Hub-Signature-256', prefix: 'sha256=' }, (t) => `sha256=${mac(t, 'hex')}`], [{ secret: 'hub', header: 'X-Line-Signature', as: 'base64' }, (t) => mac(t, 'base64')]]) {
    const f = (await a.call('namespaces/main/flows', def(signed))).data.id, { key } = (await a.call(`namespaces/main/flows/${f}/key`, {})).data;
    const send = async (text, said) => { const r = await fetch(`${a.base}/${key}`, { method: 'POST', body: text, headers: said ? { [signed.header]: said } : {} }); assert.deepEqual([r.status, await r.json()], [200, { ok: true }], 'outside, it always looks the same'); };
    await send(body); await send(body, header(body + ' ')); await send(`${body} `, header(body)); assert.equal((await told()).length, n);
    await send(body, header(body)); await send(body, header(body)); assert.deepEqual(await told(), Array(++n).fill('octo: b.txt ?'));
  }
  assert.equal((await a.call('namespaces/main/events')).data.events.filter((e) => e.type === 'not signed').length, 2, 'told once a day for each');
});
test('a service that signs the time too: late or changed, it counts for nothing; sent again, it counts once', async () => {
  const whole = 'whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw', at = () => Math.floor(Date.now() / 1000), mac = (key, text, as) => createHmac('sha256', key).update(text).digest(as);
  await a.call('secrets', { name: 'timed', value: whole });
  const def = (by) => ({ name: `by ${by}`, when: { hook: true, take: { n: 'n' }, signed: { secret: 'timed', by } }, steps: [{ notify: { text: '{{data.n}}' } }] });
  for (const bad of [{ secret: 'timed', by: 'someone' }, { secret: 'timed', by: 'slack', header: 'X-Sig' }, { by: 'slack' }]) assert.equal((await a.call('namespaces/main/flows', { ...def('slack'), when: { hook: true, signed: bad } })).status, 400, JSON.stringify(bad));
  const ways = {
    stripe: (t, text) => ({ 'Stripe-Signature': `t=${t},v1=${'0'.repeat(64)},v1=${mac(whole, `${t}.${text}`, 'hex')},v0=abc` }), // two: its Secret is being changed
    slack: (t, text) => ({ 'X-Slack-Request-Timestamp': String(t), 'X-Slack-Signature': `v0=${mac(whole, `v0:${t}:${text}`, 'hex')}` }),
    standard: (t, text) => ({ 'webhook-id': `msg_${JSON.parse(text).n}`, 'webhook-timestamp': String(t), 'webhook-signature': `v1,AAAA v1,${mac(Buffer.from(whole.slice(6), 'base64'), `msg_${JSON.parse(text).n}.${t}.${text}`, 'base64')}` }),
  };
  for (const [by, head] of Object.entries(ways)) {
    const f = (await a.call('namespaces/main/flows', def(by))).data.id, { key } = (await a.call(`namespaces/main/flows/${f}/key`, {})).data;
    const send = async (text, headers) => { const r = await fetch(`${a.base}/${key}`, { method: 'POST', body: text, headers }); assert.equal(r.status, 200); return r.json(); };
    const told = async () => (await a.call('namespaces/main/notices')).data.notices.filter((n) => n.name === `by ${by}`).map((n) => n.text).reverse();
    const text = (n) => JSON.stringify({ n, [by === 'slack' ? 'event_id' : 'id']: `e${n}` });
    await send(text(1), {}); await send(text(1), head(at() - 400, text(1))); await send(text(1), head(at() + 400, text(1))); await send(text(1), head('', text(1))); await send(text(2), head(at(), text(1)));
    // A new time with an old mark: what someone would try who overheard it.
    const old = head(at() - 400, text(1)), now = head(at(), text(1)); await send(text(1), Object.fromEntries(Object.keys(old).map((k) => [k, /time/i.test(k) ? now[k] : old[k].replace(/^t=\d+/, `t=${at()}`)])));
    assert.deepEqual(await told(), [], by);
    await send(text(1), head(at(), text(1))); await send(text(1), head(at() - 9, text(1))); await send(text(2), head(at(), text(2)));
    assert.deepEqual(await told(), ['1', '2'], `${by}: tried again with a new time, it is still the same one`);
    if (by === 'slack') {
      const ask = JSON.stringify({ type: 'url_verification', challenge: '3eZbrw1a' });
      assert.deepEqual([await send(ask, head(at(), ask)), await send(ask, {}), (await told()).length], [{ challenge: '3eZbrw1a' }, { ok: true }, 2], 'it asks whether the address is right');
    }
  }
});
test('the example of GitHub: the signature it says is right', async () => { // docs.github.com, "Validating webhook deliveries"
  assert.equal(createHmac('sha256', "It's a Secret to Everybody").update('Hello, World!').digest('hex'), '757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17');
});
