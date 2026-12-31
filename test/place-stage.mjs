// What the tests of a place share (place.test.mjs, uses.test.mjs): one place of its own for every scene, running on this
// machine, with a clock that is moved on instead of waited for, and the calls a scene makes. No Cloudflare account.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
const WebSocket = createRequire(import.meta.url)('ws');

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const mf = new Miniflare(convertV4MiniflareOptions({ host: '127.0.0.1', port: 0, name: 'hub', modulesRoot: root, compatibilityDate: '2026-12-01',
  modules: ['test/place-hub.js', ...['place', 'road', 'api', 'agent', 'past', 'boards', 'controls', 'files', 'rollouts', 'flowdef', 'flows', 'guards', 'judge', 'keys', 'said', 'signed', 'sum', 'usage', 'values'].map((f) => `core/src/place/${f}.js`), ...['budget', 'bytes', 'made', 'shape', 'phone'].map((f) => `core/src/${f}.js`)].map((f) => ({ type: 'ESModule', path: join(root, f) })),
  bindings: { MINT_KEY: randomBytes(32).toString('hex') }, durableObjects: { PLACE: { className: 'Place', useSQLite: true }, HOME: { className: 'Home', useSQLite: true } } }));
export const base = String(await mf.ready).replace(/\/$/, '');

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const until = async (f, s = 60) => // long: on a busy machine an alarm may come much later than asked
  { for (const end = Date.now() + s * 1000; Date.now() < end; await sleep(50)) if (await f()) return true; return false; };
export const inside = async (ns, call, ...args) => { const r = await (await fetch(`${base}/t/${ns}/${call}`, { method: 'POST', body: JSON.stringify(args) })).json(); if ('threw' in r) throw new Error(r.threw); return r.out; };
export const post = async (key, message) => { const r = await fetch(`${base}/${key}`, { method: 'POST', body: JSON.stringify(message) }); return r.status === 404 ? null : r.json(); };
export const OWNER = { id: 'owner', kind: 'owner', hosts: ['works.example', 'later.example', 'refuses.example', 'never.example'], secrets: ['TOKEN'] };
let places = 0;
/** One place, and what the scenes do with it. */
export async function open() {
  const ns = `n${String(++places).padStart(11, 'x')}`, me = { ns };
  me.ask = (method, path, body, { who = OWNER, query } = {}) => inside(ns, 'api', who, method, path, body ?? null, query ?? {});
  const ok = async (...a) => { const r = await me.ask(...a); assert.equal(r.status, 200, `${a[0]} ${a[1]}: ${JSON.stringify(r.body)}`); return r.body; };
  me.get = (path, query) => ok('GET', path, null, { query }); me.put = (path, body = {}) => ok('POST', path, body);
  me.nap = () => mf.unsafeEvictDurableObject('hub', 'Place', { name: ns, webSockets: 'hibernate' }).catch((e) => { if (!/not currently running/.test(e.message)) throw e; }); // asleep already
  me.crash = () => mf.unsafeEvictDurableObject('hub', 'Place', { name: ns, webSockets: 'close' });
  me.rows = () => inside(ns, 'rows'); me.time = () => inside(ns, 'time');
  me.skip = async (minutes) => { await me.nap(); await inside(ns, 'skip', minutes * 60); };
  /** Time passes, and these go on talking all the while. */
  me.pass = async (minutes, devices) => { for (let left = minutes; left > 0; left -= 5) { await me.skip(Math.min(5, left)); for (const d of devices) await (d.say ? d.say({}) : post(d.key, {})); } };
  me.device = (name, tags = [], more = {}) => me.put('devices', { name, tags, ...more });
  me.link = (key) => new Promise((yes, no) => {
    const ws = new WebSocket(`${base.replace('http', 'ws')}/${key}`), d = { ws, key, got: [], desired: null, every: null, show: {}, commands: [], closed: null };
    ws.on('message', (m) => { const x = JSON.parse(m); d.got.push(x); if (x.desired) d.desired = x.desired; if (x.every) d.every = x.every; if (x.show) Object.assign(d.show, x.show); for (const c of x.commands ?? []) if (!d.commands.some((y) => y.id === c.id)) d.commands.push(c); });
    ws.on('close', (c) => { d.closed = c; }); ws.on('error', no); ws.on('open', () => yes(d));
    let n = 0;
    d.say = async (m) => { const msg = ++n; ws.send(JSON.stringify({ ...m, msg })); await until(() => d.closed !== null || d.got.some((x) => x.msg === msg)); return d.got.findLast((x) => x.msg === msg); };
  });
  me.joined = async (name, tags, more) => { const d = await me.device(name, tags, more), l = await me.link(d.key); l.id = d.id; return l; };
  me.told = async () => (await me.get('notices')).notices.map((n) => n.text).reverse();
  me.log = async (type) => (await me.get('events')).events.filter((e) => e.type === type);
  me.flow = async (def) => (await me.put('flows', def)).id;
  me.trace = async (id) => (await me.get(`flows/${id}`)).runs.map((r) => ({ ...r, trace: r.trace.map((t) => `${t.step}: ${t.what}`) }));
  await me.put('settings', { zone: 'Asia/Tokyo' });
  /** Moves the clock to a time of day in Tokyo. */
  me.at = async (hm) => { const t = await me.time(), now = (t + 9 * 3600) % 86400, [h, m] = hm.split(':').map(Number); await inside(ns, 'skip', (h * 3600 + m * 60 - now + 86400) % 86400); };
  return me;
}
export const isSet = (d, key, value) => until(() => d.desired?.[key] === value);
