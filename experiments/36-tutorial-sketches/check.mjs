// The three sketches of the tutorials on a real ESP32, read out of the pages. See README.md.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { install, sleep, stopAll, until } from '../../test/local.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..'), lib = join(root, '..', 'hubship-arduino'), work = join(root, '.check', 'sketches'), PORT = 8951;
const host = Object.values(networkInterfaces()).flat().find((i) => i.family === 'IPv4' && !i.internal)?.address, only = process.argv.slice(2);
let bad = 0; const say = (what, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok ' : 'BAD', what, more); };
// What stands in for the parts: lines on the serial port. "pin 25 0" is what digitalRead(25) says from then on;
// "wire 6666 8000" is what the sensor on I2C answers; until then it is the real, empty bus.
const PARTS = `
static int8_t pins_[64]; static bool setUp_ = false, wired_ = false; static uint8_t six_[6]; static int at_ = 0;
static int pin_(int p) { if (!setUp_) { memset(pins_, 1, sizeof pins_); setUp_ = true; } return pins_[p]; }
static void hear_() { static String l; while (Serial.available()) { char c = Serial.read(); if (c != '\\n') { l += c; continue; } int a, b; if (sscanf(l.c_str(), "pin %d %d", &a, &b) == 2) { pin_(a); pins_[a] = b; } unsigned x, y; if (sscanf(l.c_str(), "wire %x %x", &x, &y) == 2) { six_[0] = x >> 8; six_[1] = x; six_[3] = y >> 8; six_[4] = y; wired_ = true; } Serial.println("HEARD " + l); l = ""; } }
#ifdef TwoWire_h
static struct { void begin(int a, int b) { Wire.begin(a, b); } void beginTransmission(uint8_t a) { Wire.beginTransmission(a); } void write(uint8_t v) { Wire.write(v); }
  int endTransmission() { int r = Wire.endTransmission(); return wired_ ? 0 : r; } int requestFrom(uint8_t a, uint8_t n) { at_ = 0; return wired_ ? n : Wire.requestFrom(a, n); } int read() { return wired_ ? six_[at_++] : Wire.read(); } } wire_;
#define Wire wire_
#endif
#define digitalRead pin_
`;
function sketch(page, address) {
  const c = /```cpp\n([\s\S]*?)```/.exec(readFileSync(join(root, 'docs/guide', `${page}.ja.md`), 'utf8'))[1];
  const put = (t, from, to) => { if (!t.includes(from)) throw new Error(`${page} no longer says ${from}`); return t.replace(from, to); };
  let t = c; for (const [from, to] of [['"Wi-Fi の名前"', 'TEST_WIFI_SSID'], ['"Wi-Fi のパスワード"', 'TEST_WIFI_PASSWORD'], ['"wss://<自分のアドレス>/<端末の鍵>"', 'TEST_ADDRESS'], ['NetworkClientSecure net;', 'NetworkClient net;'], ['  net.useBuiltinCACertBundle();\n', ''], ['  device.loop();', '  device.loop(); hear_();'], ['#include <HubShip.h>\n', `#include <HubShip.h>\n${PARTS}`]]) t = put(t, from, to);
  return t.includes('Serial.begin') ? t : put(t, 'void setup() {\n', 'void setup() {\n  Serial.begin(115200);\n');
}
async function on(page, run) {
  const box = join(work, page.replaceAll('-', '_')), name = page.replaceAll('-', '_'), cmd = join(box, 'cmd'), done = join(box, 'done'); mkdirSync(box, { recursive: true }); for (const f of [cmd, done]) rmSync(f, { force: true });
  const d = await call(`${at}/devices`, { name: page, tags: [page] }), view = () => call(`${at}/devices/${d.id}`);
  writeFileSync(join(box, `${name}.ino`), sketch(page));
  writeFileSync(join(box, 'build_config.toml'), '[defines]\nTEST_WIFI_SSID = "TEST_WIFI_SSID"\nTEST_WIFI_PASSWORD = "TEST_WIFI_PASSWORD"\nTEST_ADDRESS = "TEST_ADDRESS"\n');
  writeFileSync(join(box, 'sketch.yaml'), readFileSync(join(lib, 'tests/device/sketch.yaml'), 'utf8').replaceAll('../../', lib));
  writeFileSync(join(box, `test_${name}.py`), `import os, time\ndef test_sketch(dut):\n    end = time.time() + 240\n    while not os.path.exists(${JSON.stringify(done)}) and time.time() < end:\n        if os.path.exists(${JSON.stringify(cmd)}):\n            line = open(${JSON.stringify(cmd)}).read(); os.remove(${JSON.stringify(cmd)}); dut.write(line)\n        try: dut.expect(r'[^\\r\\n]+', timeout=0.1)\n        except Exception as e:\n            if 'TIMEOUT' not in type(e).__name__: raise\n    assert os.path.exists(${JSON.stringify(done)})\n`);
  const out = openSync(join(work, `${page}.log`), 'w', 0o600); let ended = null;
  const py = spawn('uv', ['run', '--env-file', '.env', 'pytest', box, '--profile', 'esp32', '-p', 'no:cacheprovider'], { cwd: join(lib, 'tests'), env: { ...process.env, TEST_ADDRESS: `ws://${host}:${PORT}/${d.key}` }, stdio: ['ignore', out, out] }); py.on('exit', (code) => { ended = code; });
  const part = async (line) => { writeFileSync(cmd + '.new', line + '\n'); renameSync(cmd + '.new', cmd); await until(() => !existsSync(cmd), 10); };
  try {
    const there = await until(async () => ended !== null || (await view()).online, 1200); say(`${page}: written, and connected`, there && ended === null); if (ended !== null) return;
    await run({ d, view, part, state: async (k, v, s = 15) => until(async () => (await view()).state?.[k] === v, s), points: async (n) => { const p = await call(`${at}/datasets/${(await view()).dataset}/points?name=${n}`).catch(() => null); return (p?.points ?? []).map((x) => x[1]); }, set: (set) => call(`${at}/desired`, { to: d.id, set }), events: async () => (await view()).events.filter((e) => e.type === 'press').length });
  } finally { writeFileSync(done, ''); await until(() => ended !== null, 60); say(`${page}: the run on the board ended well`, ended === 0); }
}
let at, call;
try {
  const a = await install(PORT, {}, { ip: '0.0.0.0' }); await a.owner();
  call = async (path, body) => { const r = await a.call(path, body); if (r.status !== 200) throw new Error(`${path.replace(/[\w-]{30,}/g, '…')}: ${r.status}`); return r.data; };
  at = 'namespaces/main';
  const all = {
    'make-room': async (b) => {
      say('no sensor there: it says so, and sends no value', await b.state('sensor', 'no answer', 30) && !(await b.points('temp')).length);
      await b.part('wire 6666 8000'); await b.set({ every: 2 }); // 0x6666 is 25 degrees, 0x8000 is 50 %
      say('the sensor answers: the values are right', await until(async () => (await b.points('temp')).length > 1, 30) && Math.abs((await b.points('temp')).at(-1) - 25) < 0.01 && Math.abs((await b.points('hum')).at(-1) - 50) < 0.01, `${(await b.points('temp')).at(-1)} ${(await b.points('hum')).at(-1)}`);
      say('and it says it is well', await b.state('sensor', 'ok'));
      const f = await call(`${at}/flows`, { name: 'fan', when: { of: b.d.id, point: 'temp', above: 28, calm: '10s' }, steps: [{ desired: { to: b.d.id, set: { fan: 'on' } } }], after: [{ desired: { to: b.d.id, set: { fan: 'off' } } }] });
      await b.part('wire 7000 8000'); say('31.6 degrees: the fan goes on by itself', await b.state('fan', 'on', 30)); // 0x7000
      await b.part('wire 6666 8000'); say('cool again: it goes off', await b.state('fan', 'off', 60)); void f;
    },
    'make-button': async (b) => {
      say('the door is open to begin with', await b.state('door', 'open'));
      await b.part('pin 26 0'); say('closed', await b.state('door', 'closed')); await b.part('pin 26 1'); say('open', await b.state('door', 'open'));
      for (const n of [1, 2]) { await b.part('pin 25 0'); await sleep(300); await b.part('pin 25 1'); say(`press ${n}: one event`, await until(async () => await b.events() === n, 10)); await sleep(500); }
      say('letting go is no press', await b.events() === 2);
    },
    'make-screen': async (b) => {
      await call(`${at}/commands`, { to: b.d.id, name: 'reset' }); say('back to nothing', await until(async () => (await b.points('guests')).at(-1) === 0, 20));
      for (const n of [1, 2, 3]) { await b.part('pin 25 0'); await sleep(200); await b.part('pin 25 1'); say(`guest ${n} is counted`, await until(async () => (await b.points('guests')).at(-1) === n, 15)); }
      await call(`${at}/commands`, { to: b.d.id, name: 'reset' }); say('back to nothing again', await until(async () => (await b.points('guests')).at(-1) === 0, 20));
    },
  };
  for (const [page, run] of Object.entries(all)) if (!only.length || only.includes(page)) await on(page, run);
} catch (e) { bad++; console.log('BAD', e.message); } finally { stopAll(); }
console.log(bad ? `${bad} bad` : 'all well'); process.exit(bad ? 1 : 0);
