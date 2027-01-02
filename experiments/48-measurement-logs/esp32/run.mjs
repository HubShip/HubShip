// An ESP32 writes logs to a HubShip on Cloudflare; what the board says is compared with what was kept.
//   HUBSHIP_AT=<file with the console URL> ARDUINO_TESTS=<hubship-arduino/tests, with its .env> node run.mjs "ws i16 1000 15 1000 1" …
// The words of a run: ws or http, i16 or text, times a second, seconds, ms of a piece, pieces that may be on their way.
// KEEP=1 leaves the logs there. No URL is printed.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from '../../../test/local.mjs';
const here = dirname(fileURLToPath(import.meta.url)), tests = process.env.ARDUINO_TESTS, dir = mkdtempSync(join(tmpdir(), 'logger-')), out = join(dir, 'out'), runs = process.argv.slice(2), name = process.env.NAME ?? 'zz-check-esp32', hide = (s) => s.replace(/(https?|wss?):\/\/[^\s"']+/g, '<url>');
const hub = await (await start()).open(); let said = '';
const code = await new Promise((done) => { const p = spawn('uv', ['run', '--project', tests, '--env-file', join(tests, '.env'), 'pytest', join(here, 'logger'), '--profile', 'esp32', '-x', '-q'], { cwd: here, env: { ...process.env, LOG_CONNECT: hub.connect, LOG_DEVICE: name, LOG_RUNS: JSON.stringify(runs), LOG_OUT: out } }); for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { said += d; }); p.on('exit', done); });
if (code) console.log(hide(said).split('\n').filter((l) => !/ READY\r?$/.test(l)).join('\n').slice(-2500));
let lines = []; try { lines = readFileSync(out, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { /* none */ }
for (const r of lines) {
  if (r.error) { console.log(r.what, '→', r.error); continue; }
  const b = Buffer.from(await (await fetch(`${hub.console}api/logs/${r.log}/data`)).arrayBuffer()), text = r.what.split(' ')[1] === 'text', t = [], ok = []; let wrong = 0;
  if (text) for (const l of b.toString().trim().split('\n')) t.push(Number(l.split(',')[0])); else for (let p = 0; p < b.length; p += 16) t.push(b.readUInt32LE(p));
  const first = (k, v) => v === (k % 16000) - 8000; if (text) b.toString().trim().split('\n').forEach((l, k) => { if (!first(k, Number(l.split(',')[1]))) wrong++; }); else for (let k = 0; k < t.length; k++) if (!first(k, b.readInt16LE(k * 16 + 4))) wrong++;
  const gaps = t.slice(1).map((x, i) => x - t[i]).sort((x, y) => x - y), l = await hub.get(`logs/${r.log}`);
  console.log(`${r.what}: taken ${r.made}, lost ${r.lost}, kept ${t.length} rows${wrong ? `, WRONG ${wrong}` : ''} = ${b.length} bytes; between two ${gaps[0]}…${gaps[gaps.length >> 1]}…${gaps.at(-1)} us; ring ${r.ring} rows, at most ${r.most} waiting; building ${r.build_ms} ms, writing ${r.write_ms} ms, slowest answer ${r.slowest_ms} ms; free memory ${r.heap}, least ${r.least}; RSSI ${r.rssi}; ${r.bad || l.note}`);
  if (!process.env.KEEP) await hub.call(`logs/${r.log}/remove`, {});
}
if (!process.env.KEEP) { const d = (await hub.get('devices')).devices.find((x) => x.identifier === name); if (d) await hub.call(`devices/${d.id}/remove`, {}); }
rmSync(dir, { recursive: true, force: true }); process.exit(code);
