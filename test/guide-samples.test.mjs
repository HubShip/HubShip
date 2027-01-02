// The samples of the guide, taken out of the pages as they stand. The page with a temperature and a switch (app.md) is opened
// in a browser, against a stand-in that answers as the page says. The samples of the libraries, the test of test.md and the
// lines with curl run against test/stand-in.mjs. JSON, JavaScript and Python must be well formed. The sketches are compiled by hand.
import assert from 'node:assert/strict';
import { execFile, execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, symlinkSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { standIn } from './stand-in.mjs';

const guide = new URL('../docs/guide/', import.meta.url).pathname, dir = mkdtempSync(join(tmpdir(), 'guide-samples-'));
const blocks = (page, kind) => [...readFileSync(join(guide, page), 'utf8').matchAll(new RegExp('```' + kind + '\\n([\\s\\S]*?)```', 'g'))].map((m) => m[1]);
const pages = readdirSync(guide).filter((f) => f.endsWith('.md') && !/^(build-your-own|cloudflare-parts)/.test(f));
after(() => rmSync(dir, { recursive: true, force: true }));

test('JSON, JavaScript and Python are well formed', () => {
  const PYTHON = ['/usr/bin/python3', '/usr/local/bin/python3', '/opt/homebrew/bin/python3'].find(existsSync); let n = 0;
  for (const page of pages) {
    for (const text of blocks(page, 'json')) { JSON.parse(text); n++; }
    for (const text of blocks(page, 'js')) { const f = join(dir, 'a.mjs'); writeFileSync(f, text); execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); n++; }
    if (PYTHON) for (const text of blocks(page, 'python')) { execFileSync(PYTHON, ['-c', 'import ast, sys; ast.parse(sys.stdin.read())'], { input: text, stdio: ['pipe', 'pipe', 'pipe'] }); n++; }
  }
  assert.ok(n >= 16, `only ${n} samples were found`);
});

const clients = new URL('../clients/', import.meta.url).pathname, until = async (fn, seconds = 15) => { for (const end = Date.now() + seconds * 1000; Date.now() < end; await new Promise((d) => setTimeout(d, 50))) if (fn()) return true; return false; };
for (const ja of ['', '.ja']) test(`library${ja}.md: the samples connect, receive and send`, async () => {
  const s = await standIn(), at = mkdtempSync(join(dir, 'library-')); mkdirSync(join(at, 'node_modules')); symlinkSync(join(clients, 'js'), join(at, 'node_modules', 'hubship'));
  const ours = (text) => { const t = text.replace(/https:\/\/<[^>]+>\/<[^>]+>/, s.connect); assert.notEqual(t, text); return t; };
  const [can, sample] = blocks(`library${ja}.md`, 'js'), js = ours(sample.replace('device.start();', `${can}\ndevice.start();`)), py = ours(blocks(`library${ja}.md`, 'python')[0]), env = { ...process.env, HOME: at, PYTHONPATH: join(clients, 'python'), PYTHONUNBUFFERED: '1' };
  assert.ok(js.includes('60_000')); writeFileSync(join(at, 'a.mjs'), js.replace('60_000', '200')); writeFileSync(join(at, 'a.py'), py);
  try {
    for (const [i, command] of [[process.execPath, 'a.mjs'], ['python3', 'a.py']].entries()) {
      const p = spawn(command[0], [command[1]], { cwd: at, env }); let out = ''; p.stdout.on('data', (x) => { out += x; }); p.stderr.on('data', (x) => { out += x; });
      try {
        assert.ok(await until(() => s.rows('climate').length > i * 1000), out); const d = s.device('desk-pc'); assert.equal(typeof s.rows('climate').at(-1).data.temp, 'number');
        await fetch(`${s.api}/settings`, { method: 'POST', body: JSON.stringify({ to: 'desk-pc', set: { light: command[1] } }) }); assert.ok(await until(() => out.includes(`light ${command[1]}`)), out);
        const { id } = await (await fetch(`${s.api}/commands`, { method: 'POST', body: JSON.stringify({ to: 'desk-pc', name: 'beep' }) })).json(); assert.ok(await until(() => d.commands.find((c) => c.id === id).result === 'succeeded'), out);
      } finally { p.kill('SIGKILL'); s.rows('climate').length = i ? 0 : 1000; s.rows('climate').fill({ time: '2027-01-01T00:00:00.000Z', device: 'x', data: {} }); }
    }
  } finally { s.close(); }
});
for (const ja of ['', '.ja']) test(`test${ja}.md: the test passes with the pretend device, and fails without the report`, async (t) => {
  const pytest = join(clients, 'python', '.venv', 'bin', 'pytest'); if (!existsSync(pytest)) return t.skip('no pytest: uv sync in clients/python');
  const s = await standIn(), at = mkdtempSync(join(dir, 'test-')), text = blocks(`test${ja}.md`, 'python')[0], file = join(at, 'test_light.py');
  const run = () => promisify(execFile)(pytest, ['-q', '-p', 'no:cacheprovider', file], { cwd: at, timeout: 60_000, env: { ...process.env, HOME: at, PYTHONPATH: join(clients, 'python'), HUBSHIP_URL: s.api, HUBSHIP_CONNECT: s.connect } }).then((r) => r.stdout, (e) => e.stdout);
  try { writeFileSync(file, text); assert.match(await run(), /1 passed/); assert.ok(text.includes('d.report(')); writeFileSync(file, text.replace('d.report(', 'len(').replaceAll('timeout=30', 'timeout=1')); s.device('test-light').state = null; assert.match(await run(), /1 failed/); } finally { s.close(); }
});
for (const ja of ['', '.ja']) test(`app${ja}.md: the lines with curl`, async () => {
  const s = await standIn(), { url } = await (await fetch(s.connect, { method: 'POST', body: '{"id":"x"}' })).json(); await fetch(`${url}/climate`, { method: 'POST', body: '{"temp":23.5}' });
  s.device('x').tags = ['upstairs', '2階'];
  try { // without an address of its own in them
    const text = blocks(`app${ja}.md`, 'sh').join('\n').replace(/^A=.*$/m, `A='${s.api}'`).replaceAll('curl ', 'curl -sS --fail -w "\\n" '), out = (await promisify(execFile)('bash', ['-ec', text])).stdout.trim().split('\n').map((l) => JSON.parse(l));
    assert.equal(out.length, 8, text); assert.deepEqual([out[4].columns.map((c) => c.how), out[4].rows[0].values], [['avg', 'min'], [23.5, 23.5]]); assert.equal(out[0].devices[0].id, 'd1'); assert.deepEqual(out[1].channels[0], { name: 'climate', fields: ['temp'] }); assert.equal(out[2].records[0].data.temp, 23.5);
    assert.deepEqual(s.device('x').settings, { light: 'on', interval: 600 }); assert.equal(s.device('x').commands[0].name, 'beep');
  } finally { s.close(); }
});

for (const [page, address, none] of [['app.md', 'https://<address>/<API key>', 'No values'], ['app.ja.md', 'https://<アドレス>/<API キー>', '値がありません']]) test(`${page}: the page shows the temperature, and the switch asks`, async (t) => {
  let browser; try { const { chromium } = await import('playwright-core'); browser = await chromium.launch({ channel: 'chrome' }); } catch { return t.skip('no Chrome'); }
  const asked = []; let status = 200, records = [{ time: '2027-01-01T09:00:00.000+09:00', device: 'd2', data: { temp: 9 } }, { time: '2027-01-01T09:01:00.000+09:00', device: 'd1', data: { temp: 23.46 } }, { time: '2027-01-01T09:02:00.000+09:00', device: 'd2', data: { temp: 9 } }];
  const server = createServer((q, r) => { let b = ''; q.on('data', (c) => { b += c; }).on('end', () => {
    asked.push([q.method, q.url, b && JSON.parse(b)]); r.writeHead(q.method === 'POST' ? status : 200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); r.end(JSON.stringify(q.method === 'POST' ? {} : { records, next: null })); }); });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  try {
    const [text] = blocks(page, 'html'); assert.ok(text.includes(address), 'the address stands in the page');
    const file = join(dir, 'room.html'); writeFileSync(file, text.replace(address, `http://127.0.0.1:${server.address().port}/key`));
    const p = await browser.newPage(); const errors = []; p.on('pageerror', (e) => errors.push(e.message)); await p.goto(pathToFileURL(file).href);
    await p.waitForFunction(() => document.getElementById('temp').textContent === '23.5' + (document.title === '居間' ? '℃' : '°C'));
    assert.deepEqual(asked[0], ['GET', '/key/channels/climate?hours=1', '']);
    await p.click('#on'); await p.waitForFunction(() => /^(Asked|頼みました)$/.test(document.getElementById('said').textContent));
    assert.deepEqual(asked.at(-1), ['POST', '/key/settings', { to: 'd1', set: { light: 'on' } }]);
    status = 403; await p.click('#off'); await p.waitForFunction(() => document.getElementById('said').textContent.includes('403')); assert.equal(asked.at(-1)[2].set.light, 'off');
    records = []; await p.reload(); await p.waitForFunction((none) => document.getElementById('temp').textContent === none, none); assert.deepEqual(errors, []);
  } finally { await browser.close(); server.close(); server.closeAllConnections(); }
});
