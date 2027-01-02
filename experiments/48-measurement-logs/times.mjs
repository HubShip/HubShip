// how long adding to a log takes on Cloudflare, by how large it is already
import { post, start, until } from '../../test/local.mjs';
const hub = await (await start()).open(), mid = (l) => { l = [...l].sort((a, b) => a - b); return `${l[l.length >> 1].toFixed(0)} (slow ${l[Math.floor(l.length * 0.95)].toFixed(0)}) ms`; }, now = () => performance.now();
const url = (await post(hub.connect, { id: 'zz-check-log' })).data.url, made = [];
const ws = new WebSocket(url.replace(/^http/, 'ws')), got = []; let wake = () => {}; ws.binaryType = 'arraybuffer'; ws.onmessage = (e) => { got.push(e.data); wake(); }; const next = async () => { while (!got.length) await new Promise((r) => { wake = r; }); return got.shift(); };
await next(); const ask = async (x) => { const t = now(); ws.send(x instanceof Uint8Array ? x : JSON.stringify(x)); const r = JSON.parse(await next()); return [now() - t, r]; };
try {
  const ping = []; for (let i = 0; i < 20; i++) { const t = now(); ws.send('ping'); await next(); ping.push(now() - t); } console.log('the way there and back:', mid(ping));
  const begin = async (title) => { const [, r] = await ask({ n: 1, log: { category: 'zz-check', title, unit: 'us', form: 'i16', fields: ['ax', 'ay', 'az', 'gx', 'gy', 'gz'] } }); made.push(r.log); return r.log; };
  const piece = (k, rows) => { const b = new DataView(new ArrayBuffer(rows * 16)); for (let i = 0; i < rows; i++) { b.setUint32(i * 16, (k * rows + i) * 1000, true); for (let j = 0; j < 6; j++) b.setInt16(i * 16 + 4 + j * 2, Math.sin((k * rows + i) / 50 + j) * 8000, true); } return new Uint8Array(b.buffer); };
  await begin('zz one by one'); const at = new Map(); let full; for (let k = 0; k < 498; k++) { const [ms, r] = await ask(piece(k, 1000)); if (r.error) { full = r; break; } const mb = Math.floor((r.bytes - 1) / 1e6), g = mb in [0] ? 0 : mb; if (!at.has(g)) at.set(g, []); at.get(g).push(ms); }
  for (const [mb, l] of at) console.log(`${mb}–${mb + 1} MB: ${mid(l)}`); const [, r8] = await ask(piece(500, 2000)); console.log('more than 8 MB:', JSON.stringify(r8));
  await begin('zz without waiting'); let t = now(); for (let k = 0; k < 400; k++) ws.send(piece(k, 1000)); let last; for (let k = 0; k < 400; k++) last = JSON.parse(await next()); console.log(`6.4 MB in pieces of 16 KB without waiting: ${((now() - t) / 1000).toFixed(1)} s, kept ${last.bytes}`);
  const h = (await post(`${url}/logs/zz-check`, { unit: 's', fields: ['temp'] })).data.log; made.push(h); const l = []; for (let k = 0; k < 20; k++) { t = now(); await post(`${url}/logs/zz-check/${h}?n=${k + 1}`, `${k},${20 + k}\n`); l.push(now() - t); } console.log('one line over HTTP:', mid(l));
  const reads = []; for (let i = 0; i < 5; i++) { t = now(); const b = await (await fetch(`${hub.console}api/log/${made[0]}/data`)).arrayBuffer(); reads.push(now() - t); if (i === 0) console.log('read', b.byteLength); } console.log('reading it:', mid(reads));
  t = now(); await hub.get('logs/zz-check'); console.log('the list:', (now() - t).toFixed(0), 'ms');
} finally { ws.close(); for (const id of made) await hub.call(`log/${id}/remove`, {}); const d = (await hub.get('devices')).devices.find((x) => x.identifier === 'zz-check-log'); await hub.call(`devices/${d.id}/remove`, {}); console.log('removed; categories left:', (await hub.get('logs')).categories.length); process.exit(0); }
