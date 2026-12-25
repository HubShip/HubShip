// How long may a device leave an HTTPS connection idle and still use it for the next request?
// One TLS 1.2 connection, HTTP/1.1. A request, a pause, a request on the same socket; then a longer pause.
// A device that reports once a minute saves a handshake every time if 60 seconds of silence are allowed.
//
//   node 09-device-conditions/keepalive.mjs            (the address is read from .check/address)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import tls from 'node:tls';
import { load } from './setup.mjs';

const state = load();
const host = readFileSync(join(state.dir, 'address'), 'utf8').trim().replace(/^https:\/\//, '');
const gaps = (process.argv[2] ?? '30,60,90,120,180,300,420,600').split(',').map(Number);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function connect() {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const socket = tls.connect({ host, port: 443, servername: host, maxVersion: 'TLSv1.2', ALPNProtocols: ['http/1.1'] }, () => resolve({ socket, handshakeMs: Date.now() - started, reused: socket.isSessionReused() }));
    socket.on('error', reject);
  });
}

/** One GET on the socket. Resolves with the status, or with what went wrong. */
function request(socket) {
  return new Promise((resolve) => {
    let text = '';
    const done = (v) => { socket.off('data', onData); socket.off('close', onClose); socket.off('error', onError); resolve(v); };
    const onData = (d) => { text += d; const m = /^HTTP\/1\.1 (\d+)[\s\S]*?\r\n\r\n/.exec(text); if (m && /"protocol"/.test(text)) done({ status: Number(m[1]) }); };
    const onClose = () => done({ closed: true });
    const onError = (e) => done({ error: e.code ?? e.message });
    socket.on('data', onData); socket.on('close', onClose); socket.on('error', onError);
    if (socket.destroyed) return done({ closed: true });
    socket.write(`GET /seen HTTP/1.1\r\nHost: ${host}\r\nAuthorization: Bearer ${state.key}\r\n\r\n`);
    setTimeout(() => done({ timeout: true }), 15_000);
  });
}

const results = [];
let c = await connect();
console.error(`first handshake ${c.handshakeMs} ms`);
let closedAt = null;
c.socket.on('close', () => { closedAt = Date.now(); });
await request(c.socket);
for (const gap of gaps) {
  const idleFrom = Date.now();
  await sleep(gap * 1000);
  const closedAfter = closedAt ? Math.round((closedAt - idleFrom) / 1000) : null;
  const r = closedAt ? { closed: true } : await request(c.socket);
  const ok = r.status === 200;
  results.push({ idleSeconds: gap, sameConnection: ok ? 'answered' : `no: ${JSON.stringify(r)}`, ...(closedAfter !== null ? { closedByServerAfterSeconds: closedAfter } : {}) });
  console.error(JSON.stringify(results.at(-1)));
  if (!ok) { c.socket.destroy(); c = await connect(); closedAt = null; c.socket.on('close', () => { closedAt = Date.now(); }); await request(c.socket); }
}
c.socket.destroy();
console.log(JSON.stringify({ gaps: results }, null, 2));
