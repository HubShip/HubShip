// A trial (check 31): every path of the product under one word, and still files in front of it. A request to a made-up
// path is then answered by Cloudflare from the still "not found" page, and the Worker is not started: on a paid plan
// every start is paid for, refused or not. Whether the Worker ran cannot be seen from here; that it does not was seen
// in check 31, on this machine and on an account, with the very settings local.mjs writes. What is seen here: the
// product works under the word, and what is refused under it looks like what is outside of it.
// The other tests run under a head as well: HUBSHIP_HEAD=<a word> node --test test/<one>.test.mjs
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

process.env.HUBSHIP_HEAD = 'h7Qx2';
const { DOOR, install, stopAll } = await import('./local.mjs');
let a;
before(async () => { a = await install(8923); await a.owner(); });
after(stopAll);

const look = async (path, init) => { const r = await fetch(a.origin + path, { redirect: 'manual', ...init }), text = await r.text(); return { status: r.status, type: r.headers.get('Content-Type'), text, headers: [...r.headers.keys()].filter((k) => !/^(date|content-length|transfer-encoding|content-encoding)$/.test(k)).sort() }; };

test('outside the word and refused under it: the same "not found"', async () => {
  const outside = await look('/wp-login.php'), old = await look(`/${DOOR}/`), under = await look(`/${a.head}/no-such-thing`), wrongKey = await look(`/${a.head}/main.d1234.abcd.efgh`, { method: 'POST', body: '{}' });
  assert.deepEqual([outside.status, outside.type.split(';')[0], outside.text.includes('not found')], [404, 'text/html', true]);
  assert.deepEqual([old.status, old.text], [404, outside.text], 'the door without the word in front of it is not there');
  for (const [name, r] of Object.entries({ under, wrongKey })) assert.deepEqual([r.status, r.type, r.text, r.headers], [outside.status, outside.type, outside.text, outside.headers], name);
  assert.equal((await look('/wp-login.php', { method: 'POST', body: 'x' })).status, 405, 'outside, the still files take no POST (and the Worker is not asked)');
});

test('under the word the product is as it was: the page, a device by both roads, a key for a program', async () => {
  const page = await look(`/${a.head}/${DOOR}`); assert.deepEqual([page.status, (await fetch(`${a.base}/${DOOR}`, { redirect: 'manual' })).headers.get('Location')], [302, `/${a.head}/${DOOR}/`]);
  assert.match((await look(`/${a.head}/${DOOR}/`)).text, /<script/);
  const d = (await a.call('namespaces/main/devices', { name: 'meter' })).data, said = await (await fetch(`${a.base}/${d.key}`, { method: 'POST', body: JSON.stringify({ now: { temp: 20 } }) })).json();
  assert.equal(typeof said.every, 'number');
  const heard = await new Promise((ok, no) => { const ws = new WebSocket(`${a.ws}/${d.key}`); ws.onmessage = (e) => { ws.close(); ok(JSON.parse(e.data)); }; ws.onerror = () => no(new Error('the line did not open')); });
  assert.equal(typeof heard.time, 'number', 'a line that stays open goes through the word too');
  const app = (await a.call('namespaces/main/apps', { name: 'wall' })).data; assert.equal((await (await fetch(`${a.base}/${app.key}/devices`)).json()).devices.length, 1);
});
