// A HubShip of its own on the account: deployed with "npm run deploy", used, deployed again, one path changed. Removed at the end.
import { spawnSync } from 'node:child_process'; import { randomBytes } from 'node:crypto'; 
const root = new URL('../../', import.meta.url).pathname, name = 'check-' + randomBytes(5).toString('hex');
let bad = 0; const t0 = Date.now(), ok = (what, x, y = true) => { const good = JSON.stringify(x) === JSON.stringify(y); if (!good) bad++; console.log(`${((Date.now() - t0) / 1000).toFixed(0).padStart(3)}s ${good ? 'ok ' : 'NOT'} ${what}${good ? '' : ': ' + JSON.stringify(x).replace(/[\w-]{20,}/g, '…')}`); };
const hide = (s) => s.replace(/https:\/\/\S+/g, '<url>').replace(/\/[\w-]{20}\//g, '/<path>/').replace(/[0-9a-f]{32}/g, '<id>');
const deploy = (...more) => { const r = spawnSync('npm', ['run', 'deploy', '--', '--name', name, ...more], { cwd: root, encoding: 'utf8' }); if (r.status) console.log(hide(r.stdout + r.stderr).slice(-1500)); return r.stdout; };
const wrangler = (...a) => spawnSync('npx', ['wrangler', ...a], { cwd: root + '/core', encoding: 'utf8', input: 'y\n' });
const ask = async (u, o = {}) => { const r = await fetch(u, { redirect: 'manual', ...o }); return { s: r.status, text: await r.text(), to: r.headers.get('location') }; }, post = (u, b) => ask(u, { method: 'POST', body: JSON.stringify(b) });
const settled = async (check) => { const from = Date.now(); for (let n = 0; n < 6;) { n = (await check().catch(() => false)) ? n + 1 : 0; if (Date.now() - from > 90_000) throw new Error('not settled'); await new Promise((r) => setTimeout(r, 400)); } return Math.round((Date.now() - from) / 1000); };
try {
  const said = deploy(), url = /open the console and bookmark it:\s+(https:\/\/\S+)/.exec(said)?.[1]; ok('the first deploy says where the console is', Boolean(url)); const { origin, pathname } = new URL(url);
  ok('the address is that of this Worker', origin.includes(name));
  console.log('    settled after', await settled(async () => (await post(origin + '/x', {})).s === 405), 's');
  const front = await ask(origin + '/'); ok('"/" is the page that says where', [front.s, front.text.includes('CONSOLE_PATH'), front.text.includes(pathname)], [200, true, false]);
  const door = await ask(url); ok('the path leads to the console', door.s, 302); const con = origin + door.to, api = async (p, b) => JSON.parse((await ask(`${con}api/${p}`, b === undefined ? {} : { method: 'POST', body: JSON.stringify(b), headers: { Origin: origin } })).text);
  ok('the page opens', (await ask(con)).s, 200); await api('state'); ok('opened once: the path alone leads to the page that explains', (await ask(url)).to, '/?opened');
  const c = await api('connections'), shared = `${origin}/${c.shared[0].url}`, connect = `${origin}/${c.connect[0].url}`, key = `${origin}/${(await api('keys', { name: 'k', can: 'look' })).url}`;
  const d = JSON.parse((await post(connect, { id: 'a' })).text).url; ok('a device sends', (await post(d + '/climate', { temp: 21 })).s, 200); ok('sending only', (await post(shared + '/climate', { temp: 22 })).s, 200);
  ok('a program reads', JSON.parse((await ask(key + '/channels/climate?hours=24')).text).records.length, 2);
  const line = (u) => new Promise((done) => { const ws = new WebSocket(u.replace('http', 'ws')); ws.onmessage = () => { ws.close(); done('open'); }; ws.onerror = () => done('refused'); }); ok('a line', [await line(d), await line(d.replace(/(\.dev)\/[\w-]+/, '$1'))], ['open', 'refused']);
  const out = []; for (const p of ['/login', '/console', pathname.slice(0, -1), ...[d, connect, shared, key, con].map((u) => new URL(u).pathname.replace(/^\/[\w-]+/, ''))]) out.push((await ask(origin + p)).s, (await post(origin + p, {})).s); ok('without the path: only files', out.every((s, i) => s === (i % 2 ? 405 : 404)));

  const again = deploy('--new', 'device'); ok('deployed again: nothing said about the console', again.includes('open the console'), false); let now;
  console.log('    settled after', await settled(async () => (await post(d + '/climate', {})).s === 405), 's'); now = await api('connections');
  ok('only the path of devices changed', [(await ask(con)).s, (await ask(key + '/devices')).s, (await ask(d)).s, now.connect[0].url.split('/')[1] === c.connect[0].url.split('/')[1], now.connect[0].url.split('/')[0] === c.connect[0].url.split('/')[0]], [200, 200, 404, true, false]);
  const moved = d.replace(/(\.dev\/)[\w-]+/, `$1${now.connect[0].url.split('/')[0]}`); ok('the same device under the new path', (await post(moved + '/climate', { temp: 23 })).s, 200); ok('and its records are there', JSON.parse((await ask(key + '/channels/climate?hours=24')).text).records.length, 3);
} catch (e) { bad++; console.log('NOT', hide(String(e.stack))); } finally { const r = wrangler('delete', '--name', name, '--force'); ok('removed', r.status, 0); }
console.log(bad ? `${bad} not right` : 'all right');
