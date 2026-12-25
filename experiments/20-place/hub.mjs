// The hub on this machine, for the demo: nothing goes out, nothing is kept.
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
const WebSocket = createRequire(import.meta.url)('ws'), src = fileURLToPath(new URL('src/', import.meta.url));
export async function hub(port, host = '127.0.0.1') {
  const OWNER = randomBytes(12).toString('hex');
  const mf = new Miniflare(convertV4MiniflareOptions({ host, port, name: 'hub', modulesRoot: src, modules: ['index.js', 'place.js', 'judge.js', 'keys.js', 'page.js'].map((f) => ({ type: 'ESModule', path: src + f })), compatibilityDate: '2026-12-01',
    bindings: { SECRET: randomBytes(24).toString('hex'), OWNER }, durableObjects: { PLACE: { className: 'Place', useSQLite: true } } }));
  const base = String(await mf.ready).replace(/\/$/, ''), json = async (r) => (r.ok ? r.json() : null);
  return { mf, page: `${base}/o/${OWNER}/`,
    owner: async (call, a = {}) => json(await fetch(`${base}/o/${OWNER}/do`, { method: 'POST', body: JSON.stringify({ call, ...a }) })),
    post: async (key, m) => json(await fetch(`${base}/${key}`, { method: 'POST', body: JSON.stringify(m) })),
    /** A device that does as it is told, and says so. */
    link: (key, first = {}) => new Promise((ok, no) => {
      const ws = new WebSocket(`${base.replace('http', 'ws')}/${key}`), d = { ws, state: first, say: (m) => ws.readyState === 1 && ws.send(JSON.stringify(m)) };
      ws.on('message', (m) => { const x = JSON.parse(m); if (x.desired) { d.state = { ...d.state, ...x.desired }; d.say({ state: d.state }); } if (x.commands?.length) d.say({ done: x.commands.map((c) => c.id) }); });
      ws.on('open', () => ok(d)); ws.on('error', no);
    }) };
}
