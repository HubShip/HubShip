// Mail: reading what comes in all its forms, Automations that begin with a mail, and destinations with several ways.
//   node --test test/mail.test.mjs        On this machine wrangler stands in for Cloudflare's mail; the real one was tried by hand.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, test } from 'node:test';
import { among, readMail } from '../core/src/mail.js';
import { get, post, sleep, start, stopAll, until } from './local.mjs';
after(stopAll);
const b64 = (x) => Buffer.from(x).toString('base64'), mail = (...l) => Buffer.from(l.join('\r\n'), 'utf8'), says = (x) => { const { proven, name, ...m } = readMail(new Uint8Array(x)); return m; };

test('a mail is read in the forms it comes in', () => {
  assert.deepEqual(says(mail('From: a@b.com', 'Subject: HubShip: =?utf-8?b?' + b64('停電の知らせ') + '?=', 'Content-Transfer-Encoding: 8bit', '', '止まりました', 'battery=82', '')), { from: 'a@b.com', subject: 'HubShip: 停電の知らせ', text: '止まりました\nbattery=82' });
  const cut = Buffer.from('停電'); assert.equal(says(mail('From: a@b.com', `Subject: =?UTF-8?B?${cut.subarray(0, 4).toString('base64')}?=`, ` =?UTF-8?B?${cut.subarray(4).toString('base64')}?=`, '', 'x')).subject, '停電'); // a letter cut in two
  assert.equal(says(mail('From: a@b.com', 'Subject: =?ISO-8859-1?Q?caf=E9_au_lait?= ok', '', 'x')).subject, 'café au lait ok');
  const jis = Buffer.from([0x1b, 0x24, 0x42, 0x44, 0x64, 0x45, 0x45, 0x1b, 0x28, 0x42]); // 停電
  assert.deepEqual(says(Buffer.concat([mail(`From: =?ISO-2022-JP?B?${jis.toString('base64')}?= <A@B.com>`, `Subject: =?ISO-2022-JP?B?${jis.toString('base64')}?=`, 'Content-Type: text/plain; charset=ISO-2022-JP', '', ''), jis])), { from: 'a@b.com', subject: '停電', text: '停電' });
  const parts = ['From: "Box" <a@b.com>', 'Subject: s', 'Content-Type: multipart/mixed; boundary="o+1"', '', 'not for us', '--o+1', 'Content-Type: multipart/alternative; boundary=in', '', '--in', 'Content-Type: text/html; charset=utf-8', '', '<p>no</p>', '--in', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: quoted-printable', '', '=E6=B8=A9=E5=BA=A6 =', '31=3D', '--in--', '--o+1', 'Content-Type: text/plain', 'Content-Disposition: attachment; filename=x.txt', '', 'a file', '--o+1--'];
  assert.equal(says(mail(...parts)).text, '温度 31='); assert.equal(readMail(new Uint8Array(mail(...parts))).name, 'Box');
  assert.equal(says(mail('From: a@b.com', 'Content-Type: text/html', '', '<html><head><title>t</title></head><body><style>p{}</style><p>A &amp; B</p><p>31&nbsp;&#176;C</p></body></html>')).text, 'A & B\n31 °C');
  for (const x of [mail(''), mail('From:', '', ''), mail('Content-Type: multipart/mixed', '', 'x'), mail('Content-Type: multipart/mixed; boundary=(', '', '--(', '', 'y'), Buffer.from([0xff, 0xfe, 0, 1])]) assert.equal(typeof says(x).text, 'string');
});
test('a sender counts only when Cloudflare found it to be true', () => {
  const ok = (...l) => readMail(new Uint8Array(mail(...l, '', 'x'))).proven, A = 'Authentication-Results: ', cf = A + 'mx.cloudflare.net; ';
  assert.equal(ok(cf + 'dmarc=pass header.from=b.com policy.dmarc=none; spf=none', 'From: a@b.com'), true);
  assert.equal(ok(cf + 'dmarc=none; spf=pass (x) smtp.helo=h; spf=pass (mx.cloudflare.net: y) smtp.mailfrom=z@b.com; arc=none', 'From: a@b.com'), true);
  assert.equal(ok(cf + 'dmarc=pass header.from=evil.com; spf=pass smtp.mailfrom=z@evil.com', 'From: a@b.com'), false);
  assert.equal(ok(cf + 'dmarc=fail header.from=b.com; spf=pass smtp.mailfrom=z@evil.com', cf + 'dmarc=pass header.from=b.com', 'From: a@b.com'), false); // the second line came with the mail
  assert.equal(ok(A + 'mx.other.net; dmarc=pass header.from=b.com', 'From: a@b.com'), false); assert.equal(ok('From: a@b.com'), false);
  assert.equal(ok(cf + 'dmarc=pass header.from=b.com', 'From: a@b.com', 'From: c@d.com'), false); assert.equal(ok(cf + 'dmarc=pass header.from=bxcom', 'From: a@b.com'), false);
  assert.ok(among(['b.com'], 'a@b.com')); assert.ok(among(['a@b.com'], 'a@b.com')); assert.ok(!among(['b.com'], 'a@x.b.com')); assert.ok(!among(['c@b.com'], 'a@b.com'));
});

const local = !process.env.HUBSHIP_AT;
test('an Automation that begins with a mail', { skip: !local }, async () => {
  const hub = await (await start()).open(), send = async (to, from, ...l) => (await fetch(`${hub.origin}/cdn-cgi/handler/email?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`, { method: 'POST', body: mail(`From: ${from}`, `To: ${to}`, 'Message-ID: <' + Math.random() + '@x.com>', ...l) })).text();
  const make = async (def) => (await hub.call('automations', def)), list = async () => (await hub.get('automations')).automations, runs = async (id) => (await hub.get(`automations/${id}/runs`)).runs;
  const a = (await make({ name: 'Power', when: { on: 'mail', tag: 'Power' }, if: { all: [{ field: 'subject', op: 'has', value: '停電' }] }, then: [{ do: 'notify', text: '{from}: {subject} / {text}' }, { do: 'write', channel: 'mails', data: { subject: '{subject}', who: '{from}' } }] })).data.id;
  assert.equal((await list())[0].address, null); assert.equal((await hub.call('options', { mail: 'HubShip@iot.example.com' })).status, 200); assert.equal((await list())[0].address, 'hubship+power@iot.example.com'); for (const bad of ['x', 'a+b@c.com', 'a@b']) assert.equal((await hub.call('options', { mail: bad })).status, 400, bad);
  await send('hubship+power@iot.example.com', 'box@home.example', 'Subject: =?utf-8?b?' + b64('停電です') + '?=', '', 'battery=82'); await until(async () => (await hub.get('notices')).notices[0]?.text === 'box@home.example: 停電です / battery=82');
  const key = await hub.key(); assert.deepEqual((await get(`${key}/channels/mails?hours=1`)).data.records.map((r) => r.data), [{ subject: '停電です', who: 'box@home.example' }]); const [r] = await runs(a); assert.deepEqual([r.what, r.from, r.subject, r.data], ['ran', 'box@home.example', '停電です', undefined]); // what it said is not kept a second time
  await send('hubship+power@iot.example.com', 'box@home.example', 'Subject: hello', '', 'x'); await until(async () => (await runs(a))[0].what === 'check');
  let n = (await hub.get('notices')).notices.length; const no = async (to) => { await send(to, 'box@home.example', 'Subject: 停電', '', 'x'); await sleep(200); assert.equal((await hub.get('notices')).notices.length, n, to); }; await no('hubship@iot.example.com'); await no('hubship+other@iot.example.com');
  const b = (await make({ name: 'Only', when: { on: 'mail', from: ['home.example'] }, then: [{ do: 'notify', text: 'only {subject}' }] })).data.id, tag = (await list()).find((x) => x.id === b).when.tag; assert.match(tag, /^[a-z2-9]{10}$/);
  await send(`hubship+${tag}@iot.example.com`, 'box@home.example', 'Subject: a', '', 'x'); await until(async () => (await runs(b))[0]?.what === 'refused'); assert.equal((await hub.get('notices')).notices.length, n); // nobody proved it
  await send(`hubship+${tag}@iot.example.com`, 'box@home.example', 'Authentication-Results: mx.cloudflare.net; dmarc=pass header.from=home.example', 'Subject: b', '', 'x'); await until(async () => (await hub.get('notices')).notices[0].text === 'only b');
  assert.equal((await make({ name: 'Twice', when: { on: 'mail', tag: 'power' }, then: [{ do: 'notify', text: 'x' }] })).status, 409); for (const when of [{ on: 'mail', tag: 'a b' }, { on: 'mail', tag: '-a' }, { on: 'mail', from: 'x' }, { on: 'mail', from: ['x y'] }]) assert.equal((await make({ name: 'Bad', when, then: [{ do: 'notify', text: 'x' }] })).status, 400, JSON.stringify(when));
  assert.equal((await make({ name: 'Bad', when: { on: 'mail' }, then: [{ do: 'set', items: { a: 1 } }] })).status, 400); n = (await hub.get('notices')).notices.length; await hub.call(`automations/${a}/on`, { on: false }); await no('hubship+power@iot.example.com');
});
test('a destination with several ways: one that does not work does not hold up the others, and it is seen', { skip: !local }, async () => {
  const got = []; let answer = 200; const other = createServer((q, r) => { let s = ''; q.on('data', (d) => { s += d; }).on('end', () => { got.push([q.url, q.headers['content-type'], s]); r.statusCode = answer; r.end(); }); }); await new Promise((r) => other.listen(0, '127.0.0.1', r)); after(() => other.close()); const at = `http://127.0.0.1:${other.address().port}`;
  const hub = await (await start()).open(), keep = (x, id) => hub.call('destinations' + (id ? '/' + id : ''), { lang: 'ja', ...x }); await hub.call('options', { mail: 'hubship@iot.example.com' });
  const id = (await keep({ name: 'All', own: true, ways: [{ by: 'push' }, { by: 'mail', to: ['me@example.com', 'you@example.com'] }, { by: 'call', form: 'text', url: at + '/secret-hook' }, { by: 'call', form: 'plain', url: at + '/plain' }] })).data.id;
  const [d] = (await hub.get('destinations')).destinations; assert.ok(!JSON.stringify(d).includes('secret-hook')); assert.ok(!JSON.stringify(d).includes('sealed')); assert.equal(d.ways[2].host, at.slice(7));
  await hub.call('automations', { name: 'Hot', when: { on: 'record', channel: 'climate' }, then: [{ do: 'notify', text: '{temp} 度', to: id }] }); await post(`${hub.shared}/climate`, { temp: 31 });
  const first = async () => (await hub.get('notices')).notices[0]; await until(async () => (await first())?.sent.length === 5); const { sent, dest } = await first(); assert.equal(dest, 'All'); assert.deepEqual(sent.map((x) => [x.by, x.to, x.error]).sort(), [['call', d.ways[2].host, undefined], ['call', d.ways[2].host, undefined], ['mail', 'me@example.com', undefined], ['mail', 'you@example.com', undefined], ['push', undefined, 'noBrowser']]);
  assert.deepEqual(got.sort(), [['/plain', 'text/plain; charset=utf-8', 'Hot\n31 度'], ['/secret-hook', 'application/json', JSON.stringify({ text: 'Hot\n31 度' })]]); assert.match(hub.log(), /send_email binding|EMAIL/i);
  // kept without showing the URL again; a refusal is seen; the sentences of HubShip itself are in the language of the console
  assert.equal((await keep({ name: 'All', own: true, ways: [{ by: 'call', id: d.ways[2].id, form: 'content' }] }, id)).status, 200); got.length = 0; answer = 404; const t = (await hub.call(`destinations/${id}/test`, { lang: 'ja' })).data.sent; assert.deepEqual(got, [['/secret-hook', 'application/json', JSON.stringify({ content: '通知は、ここに届きます。' })]]); assert.match(t[0].error, /answered 404/);
  await post(`${hub.shared}/climate`, { temp: 32 }); await until(async () => (await first()).sent[0]?.error); answer = 200;
  const out = (await hub.call('export')).data; assert.ok(!out.includes('secret-hook') && !out.includes('sealed'));
  for (const ways of [[], undefined, [{ by: 'pigeon' }], [{ by: 'mail', to: [] }], [{ by: 'mail', to: ['x'] }], [{ by: 'mail', to: ['hubship+power@iot.example.com'] }], [{ by: 'call', form: 'text' }], [{ by: 'call', form: 'text', url: 'http://example.com/' }], [{ by: 'call', form: 'text', url: 'https://10.0.0.1/' }], [{ by: 'call', form: 'x', url: 'https://example.com/' }]]) assert.equal((await keep({ name: 'Bad', ways })).status, 400, JSON.stringify(ways));
});
