// A stand-in for HubShip that speaks the protocol of the guide (docs/guide/protocol.md, docs/guide/app.md) and keeps
// everything in memory. The libraries are tested against it, in every language. It can also misbehave on purpose.
//
//   node test/stand-in.mjs [--lan] [--tls] [--port 8899]
//   → {"ready":true,"connect":"http://…","shared":"http://…","api":"http://…","test":"http://…"}
//
// It ends when its input is closed. POST to "test" makes it misbehave; GET "test" tells what it has seen:
//   {"cut":"<identifier>"}        drops the line of this device, without a word of goodbye
//   {"revoke":"<identifier>"}     its own URL stops working (404)
//   {"refuse":2}                  the next 2 URLs it hands out do not work at all
//   {"down":true}                 the connections of all devices are dropped, and new ones too, until {"down":false}
//   {"mute":true}                 lines stay open, but nothing is answered on them any more, until {"mute":false}
//   {"forget":1}                  the next message is kept, but the answer is lost together with the line
//   {"again":"<identifier>"}      hands over every Command of this device once more, also the ones that are done
//   {"answer":{"status":429,"body":"error code: 1027","times":1}}   what Cloudflare itself would say, instead of HubShip
//   {"program":{"to":"<identifier>","version":"2","url":"…"}}       the program this device should run
//   {"file":{"name":"x.bin","base64":"…"}}                          a file, then to be had at "<origin>/file/x.bin"
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as createSecure } from 'node:https';
import { networkInterfaces, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { WebSocketServer } from 'ws';
import { sheet } from '../core/src/sheet.js';

const secret = () => randomBytes(16).toString('hex');
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

export async function standIn({ port = 0, lan = false, tls = false } = {}) {
  const shared = secret(), connect = secret(), api = secret(), control = secret();
  const devices = new Map(), channels = new Map(), commands = new Map(), files = new Map(), sockets = new Set();
  const seen = { connects: [], requests: [], messages: 0, agents: [] };
  let down = false, mute = false, refuse = 0, forget = 0, answer = null, nextDevice = 1, nextCommand = 1, last = 0;
  const now = () => new Date().toISOString();

  const find = (to) => devices.get(to) ?? [...devices.values()].find((d) => d.id === to);
  const open = (d) => d.commands.filter((c) => !c.result && Date.parse(c.expires) > Date.now()).map(({ result, ...c }) => c);
  const handed = (d) => ({ time: now(), settings: d.settings, commands: open(d), ...(d.program ? { program: d.program } : {}) });
  const push = (d, x) => { if (d.line && !mute) d.line.send(JSON.stringify(x)); };

  /** Keeps records. The same device, channel and time: one record, and the later one counts. */
  function keep(channel, device, body) {
    const rows = Array.isArray(body) ? body : [{ data: body }];
    if (rows.some((r) => !r || typeof r.data !== 'object' || (r.time !== undefined && !Date.parse(r.time)))) return 400;
    const all = channels.get(channel) ?? channels.set(channel, []).get(channel);
    for (const r of rows) {
      const time = r.time ? new Date(r.time).toISOString() : new Date((last = Math.max(Date.now(), last + 1))).toISOString();
      const at = all.findIndex((x) => r.time && x.device === device && x.time === time), row = { time, device, data: r.data, arrived: Date.now() };
      if (at < 0) all.push(row); else all[at] = { ...row, replaced: (all[at].replaced ?? 0) + 1 };
    }
    return 200;
  }
  /** What a device says about itself: done, change, state, controls. */
  function told(d, m) {
    for (const r of m.done ?? []) { const c = d.commands.find((x) => x.id === r.id); d.done.push(r); if (c && !c.result) c.result = r.ok ? 'succeeded' : 'failed'; }
    if (m.state) d.state = m.state;
    if (m.controls) { d.controls = m.controls; d.said = (d.said ?? 0) + 1; }
    if (m.change) { set(d, m.change); }
  }
  function set(d, items) {
    d.settings = { ...d.settings };
    for (const [k, v] of Object.entries(items)) if (v === null) delete d.settings[k]; else d.settings[k] = v;
    push(d, { settings: d.settings });
  }
  const byUrl = (key) => [...devices.values()].find((d) => d.key === key);

  async function handle(req, res) {
    const url = new URL(req.url, 'http://x'), [, key, ...rest] = url.pathname.split('/'), origin = `${tls ? 'https' : 'http'}://${req.headers.host}`;
    const say = (status, x = {}) => { res.writeHead(status, { 'content-type': typeof x === 'string' ? 'text/plain' : 'application/json', ...CORS }); res.end(typeof x === 'string' ? x : JSON.stringify(x)); };
    let raw = ''; for await (const part of req) raw += part;
    if (req.method === 'OPTIONS') return say(204, '');
    if (key === 'file') { const f = files.get(rest[0]); if (!f) return say(404); res.writeHead(200, { 'content-length': f.length }); return res.end(f); }
    let body; try { body = raw ? JSON.parse(raw) : undefined; } catch { return say(400, { error: 'not JSON' }); }
    if (key === control) return req.method === 'GET' ? say(200, { ...seen, devices: [...devices.values()].map(({ line, ...d }) => ({ ...d, connected: !!line })), channels: Object.fromEntries(channels) }) : (command(body), say(200));
    seen.requests.push(`${req.method} ${key === connect ? 'connect' : key === shared ? 'shared' : key === api ? 'api' : 'own'}`); seen.agents.push(req.headers['user-agent'] ?? '');
    if (answer && key !== api) { const a = answer; if (--a.times <= 0) answer = null; return say(a.status, a.body); }

    if (key === shared && req.method === 'POST' && rest[0]) return say(keep(decodeURIComponent(rest[0]), null, body));
    if (key === connect && req.method === 'POST') {
      let d = body?.id ? [...devices.values()].find((x) => x.identifier === body.id) : null;
      if (!d) { d = { id: `d${nextDevice++}`, identifier: body?.id ?? null, settings: {}, state: null, commands: [], done: [], urls: 0 }; devices.set(d.id, d); }
      if (d.line) d.line.close(4001);
      Object.assign(d, { model: body?.model, version: body?.version, key: secret(), urls: d.urls + 1 });
      seen.connects.push({ id: body?.id, version: body?.version, at: Date.now() });
      const given = `${origin}/${d.key}`; if (refuse > 0) { refuse--; d.key = null; }
      return say(200, { url: given, expires: new Date(Date.now() + 7 * 86400_000).toISOString(), ...handed(d) });
    }
    const d = byUrl(key);
    if (d && req.method === 'GET' && !rest.length) return say(200, handed(d));
    if (d && req.method === 'POST') {
      if (rest[0]) { const status = keep(decodeURIComponent(rest[0]), d.id, body); return say(status, status === 200 ? handed(d) : { error: 'not a record' }); }
      told(d, body ?? {}); return say(200, handed(d));
    }
    if (key === api) return program(req.method, rest, url, body, say, origin);
    say(404, { error: 'not found' });
  }

  /** What a program with an API key asks. */
  function program(method, [what, name, more], url, body, say, origin) {
    const view = (d) => ({ id: d.id, identifier: d.identifier, settings: d.settings, state: d.state, controls: d.controls ?? { settings: {}, commands: {} }, connected: !!d.line });
    const named = (to) => [...devices.values()].find((d) => d.id === to || d.identifier === to);
    if (method === 'GET' && what === 'devices') { if (!name) return say(200, { devices: [...devices.values()].map(view) }); const d = named(decodeURIComponent(name)); return d ? say(200, view(d)) : say(404, { error: 'no such device' }); }
    if (method === 'GET' && what === 'channels' && !name) return say(200, { channels: [...channels].map(([n, rows]) => ({ name: n, fields: [...new Set(rows.flatMap((r) => Object.keys(r.data)))] })) });
    if (method === 'GET' && what === 'channels') {
      const from = url.searchParams.has('hours') ? Date.now() - url.searchParams.get('hours') * 3600_000 : Date.parse(url.searchParams.get('from') ?? 0), to = Date.parse(url.searchParams.get('to') ?? '') || Infinity, skip = Number(url.searchParams.get('after') ?? 0);
      const rows = (channels.get(decodeURIComponent(name)) ?? []).filter((r) => Date.parse(r.time) >= from && Date.parse(r.time) < to).sort((a, b) => a.time.localeCompare(b.time)), part = rows.slice(skip, skip + 100);
      if (more === 'table') { // by day (or hour, or month) and device; the named periods are not told apart here
        const q = (k, or) => (url.searchParams.get(k) ?? or).split(',').filter(Boolean), cut = { hour: 13, day: 10, month: 7 }[q('rows', 'day')], how = q('how', 'avg'), steps = [...new Set(rows.map((r) => r.time.slice(0, cut)))], fields = q('field', [...new Set(rows.flatMap((r) => Object.keys(r.data)))].join());
        const { columns, rows: lines, all } = sheet({ across: 'device', fields, how }, steps.map((s) => [s, s.replace('T', ' ')]), rows.flatMap((r) => fields.filter((f) => typeof r.data[f] === 'number').map((f) => [r.time.slice(0, cut), r.device, f, 1, r.data[f], r.data[f], r.data[f]])));
        return say(200, { columns, rows: lines.map(([time, ...values]) => ({ time, values })), all });
      }
      url.searchParams.set('after', skip + 100);
      return say(200, { records: part.map(({ time, device, data }) => ({ time, device, data })), next: skip + 100 < rows.length ? `${origin}${url.pathname}${url.search}` : null });
    }
    if (method === 'GET' && what === 'commands') { const c = commands.get(Number(name)); return c ? say(200, { id: c.id, name: c.name, result: c.result ?? (Date.parse(c.expires) < Date.now() ? 'timed out' : null) }) : say(404, { error: 'no such command' }); }
    if (method === 'POST' && what === 'settings' && typeof body?.to === 'object') { for (const d of devices.values()) if (d.tags?.includes(body.to.tag)) set(d, body.set); return say(200); }
    if (method === 'POST' && (what === 'settings' || what === 'commands')) {
      const d = named(body?.to); if (!d) return say(404, { error: 'no such device' });
      if (what === 'settings') { set(d, body.set); return say(200); }
      const c = { id: nextCommand++, name: body.name, args: body.args ?? {}, expires: new Date(Date.now() + (body.timeout ?? 60) * 1000).toISOString() };
      d.commands.push(c); commands.set(c.id, c); push(d, { commands: [c] }); return say(200, { id: c.id });
    }
    say(404, { error: 'not found' });
  }

  function command(c) {
    const d = [...devices.values()].find((x) => x.identifier === (c.cut ?? c.revoke ?? c.again ?? c.program?.to));
    if (c.cut) d.line?.terminate();
    if (c.revoke) { d.key = null; d.line?.terminate(); }
    if (c.again) push(d, { commands: d.commands.map(({ result, ...x }) => x) });
    if (c.program) { d.program = { version: c.program.version, url: c.program.url }; push(d, { program: d.program }); }
    if (c.file) files.set(c.file.name, Buffer.from(c.file.base64, 'base64'));
    if (c.refuse) refuse = c.refuse;
    if (c.forget) forget = c.forget;
    if (c.answer) answer = { times: 1, ...c.answer };
    if (c.mute !== undefined) mute = c.mute;
    if (c.down !== undefined) { down = c.down; if (down) for (const s of sockets) if (!s.control) s.destroy(); }
  }

  const lines = new WebSocketServer({ noServer: true });
  const act = (req, res) => {
    const ours = [control, api].includes(req.url.split('/')[1]); // whoever tests is not cut off
    if (down && !ours) return req.socket.destroy();
    if (ours) req.socket.control = true;
    handle(req, res).catch((e) => { res.writeHead(500); res.end(String(e.stack)); });
  };
  let server, cert;
  if (tls) { // a certificate nobody has vouched for
    const at = mkdtempSync(join(tmpdir(), 'stand-in-'));
    await promisify(execFile)('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(at, 'key'), '-out', join(at, 'cert'), '-days', '2', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost']);
    server = createSecure({ key: readFileSync(join(at, 'key')), cert: cert = readFileSync(join(at, 'cert'), 'utf8') }, act); rmSync(at, { recursive: true });
  } else server = createServer(act);
  server.on('connection', (s) => { sockets.add(s); s.on('close', () => sockets.delete(s)); s.on('error', () => {}); });
  server.on('upgrade', (req, socket, head) => {
    if (down) return socket.destroy();
    seen.requests.push('WS own'); seen.agents.push(req.headers['user-agent'] ?? '');
    const d = byUrl(req.url.slice(1)), a = answer; if (a && --a.times <= 0) answer = null;
    if (!d || a) return socket.end(`HTTP/1.1 ${a ? a.status : 404} No\r\nContent-Length: 0\r\nConnection: close\r\n\r\n`);
    lines.handleUpgrade(req, socket, head, (line) => {
      d.line?.close(4000); d.line = line;
      line.on('close', () => { if (d.line === line) d.line = null; });
      line.on('error', () => {});
      push(d, handed(d));
      line.on('message', (raw) => {
        if (mute) return;
        if (String(raw) === 'ping') return line.send('pong');
        let m; try { m = JSON.parse(raw); } catch { return line.send(JSON.stringify({ status: 400, error: 'not JSON' })); }
        seen.messages++;
        const status = m.channel ? keep(m.channel, d.id, m.records) : 200; if (!m.channel) told(d, m);
        if (forget > 0) { forget--; return line.terminate(); }
        if (m.n !== undefined) line.send(JSON.stringify({ n: m.n, status, ...(status === 200 ? {} : { error: 'not a record' }) }));
      });
    });
  });
  await new Promise((done) => server.listen(port, lan ? '0.0.0.0' : '127.0.0.1', done));
  const host = lan ? Object.values(networkInterfaces()).flat().find((i) => i.family === 'IPv4' && !i.internal).address : tls ? 'localhost' : '127.0.0.1';
  const at = `${tls ? 'https' : 'http'}://${host}:${server.address().port}`;
  const urls = { connect: `${at}/${connect}`, shared: `${at}/${shared}`, api: `${at}/${api}`, test: `${at}/${control}`, cert };
  return {
    ...urls, command, rows: (channel) => channels.get(channel) ?? [], device: (identifier) => [...devices.values()].find((d) => d.identifier === identifier), seen,
    close: () => { for (const s of sockets) s.destroy(); server.close(); },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const has = (x) => process.argv.includes(x), port = has('--port') ? Number(process.argv[process.argv.indexOf('--port') + 1]) : 0;
  const s = await standIn({ port, lan: has('--lan'), tls: has('--tls') });
  console.log(JSON.stringify({ ready: true, connect: s.connect, shared: s.shared, api: s.api, test: s.test, cert: s.cert }));
  process.stdin.on('end', () => { s.close(); process.exit(0); }).resume();
}
