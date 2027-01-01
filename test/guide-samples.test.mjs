// The samples of the guide, taken out of the pages as they stand. The page with a temperature and a switch (app.md) is opened
// in a browser, against a stand-in that answers as the page says. The others are only read: JSON, JavaScript and Python must
// be well formed. The libraries do not have this form yet, so nothing here shows that they work (docs/research/guide-ahead.ja.md).
// The sketches are compiled by hand.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { pathToFileURL } from 'node:url';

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
