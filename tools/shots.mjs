// Takes the pictures of the guide (docs/guide/img/): the product on this machine, with a made-up day of values.
//   node tools/shots.mjs
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { Device } from '../clients/js/device.js';
import { CODE, DOOR, install, sleep, stopAll } from '../test/local.mjs';

const out = join(dirname(fileURLToPath(import.meta.url)), '../docs/guide/img'), PORT = 8941, base = `http://localhost:${PORT}/${DOOR}/`;
mkdirSync(out, { recursive: true });
let browser, back; const lines = [];
try {
  await install(PORT);
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({ locale: 'ja-JP', timezoneId: 'Asia/Tokyo', viewport: { width: 1000, height: 640 } }), page = await context.newPage();
  const cdp = await context.newCDPSession(page); await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  await page.goto(`${base}#setup=${CODE}`); await page.getByRole('button', { name: '最初のパスキーを作る' }).click(); await page.getByRole('heading', { name: 'はじめに' }).waitFor();
  const api = (path, body) => page.evaluate(async ([p, b]) => { const r = await fetch('api/' + p, b ? { method: 'POST', body: JSON.stringify(b) } : {}); if (!r.ok) throw new Error(await r.text()); return r.json(); }, [path, body]);
  const ns = 'namespaces/' + (await api('state')).namespaces[0].id, post = (key, body) => fetch(`http://localhost:${PORT}/${key}`, { method: 'POST', body: JSON.stringify(body) }).then((r) => { if (!r.ok) throw new Error(String(r.status)); });
  // Two houses, yesterday and today: cool at night, warm after noon, the first one warmer.
  const now = Date.now(), hour = (ago) => ((now - ago * 1000) / 3_600_000 + 9) % 24, warm = (h) => Math.max(0, Math.sin(((h - 7) / 13) * Math.PI));
  for (const [name, tags, low, high, state] of [['1号ハウスの温度計', ['1号ハウス'], 14, 19, { battery: 'ok' }], ['2号ハウスの温度計', ['2号ハウス'], 13, 14, { battery: 'ok' }], ['1号ハウスの換気扇', ['1号ハウス', '換気扇'], 0, 0, { fan: 'on' }], ['2号ハウスの換気扇', ['2号ハウス', '換気扇'], 0, 0, { fan: 'off' }], ['出荷場の画面', ['画面'], 0, 0, { page: 'today' }], ['裏口の扉', ['出荷場'], 0, 0, { door: 'closed' }]]) {
    const { key } = await api(`${ns}/devices`, { name, tags });
    if (high) for (let end = 0; end < 40; end += 5) { // a few hours in one message
      const ago = Array.from({ length: 30 }, (_, i) => Math.round((end + 5) * 3600 - i * 600)).filter((a) => a > 60);
      await post(key, { rows: { ago, temp: ago.map((a, i) => Math.round((low + high * warm(hour(a)) + Math.sin(i * 1.7) * 0.25) * 10) / 10) } });
    }
    if (name === '裏口の扉') { back = key; await post(key, { state }); continue; }
    const d = new Device(`ws://localhost:${PORT}/${key}`); d.state(state); d.start(); lines.push(d);
  }
  await sleep(4000);
  await page.getByRole('navigation').getByRole('link', { name: '端末', exact: true }).click(); await page.getByRole('link', { name: '出荷場の画面' }).waitFor(); await sleep(1000);
  await page.locator('section').filter({ has: page.getByRole('heading', { name: '端末', exact: true }) }).first().screenshot({ path: join(out, 'devices.png') });
  await page.goto(`${base}view/`); await page.locator('svg.graph').first().waitFor(); await page.getByRole('button', { name: '昨日', exact: true }).click(); await sleep(2000);
  await page.screenshot({ path: join(out, 'view.png'), fullPage: true });
  await page.goto(base); await page.getByRole('navigation').waitFor();
  // The screen in a shop: a browser that is a device (<key>/screen).
  const shop = await api(`${ns}/devices`, { name: '店の画面', tags: ['店の画面'] });
  for (const [name, guests] of [['駅前店', 128], ['本店', 96], ['港店', 74]]) { const { key } = await api(`${ns}/devices`, { name, tags: ['店'] }); await post(key, { now: { guests } }); }
  await api(`${ns}/boards`, { name: 'きょうの来店', point: 'guests', of: ['店'], to: ['店の画面'], order: 'high' });
  const wall = await (await browser.newContext({ locale: 'ja-JP', timezoneId: 'Asia/Tokyo', viewport: { width: 1000, height: 560 } })).newPage();
  await wall.goto(`http://localhost:${PORT}/${shop.key}/screen`); await wall.getByText('駅前店').waitFor(); await sleep(1500); await wall.screenshot({ path: join(out, 'shop.png') });
  // What is told: two Workflows, one that began and one that is over.
  const hot = await api(`${ns}/devices`, { name: '育苗ハウス', tags: ['育苗'] });
  await api(`${ns}/flows`, { name: '暑い', when: { of: hot.id, point: 'temp', above: 32, calm: '1s' }, steps: [{ notify: { text: '{{device}}が暑い: {{value}} 度' } }], after: [{ notify: { text: '{{dataset}}は、治まりました' } }] });
  await api(`${ns}/flows`, { name: '開けっぱなし', when: { of: ['出荷場'], state: 'door', is: 'open' }, steps: [{ notify: { text: '{{device}}が、開いたまま' } }] });
  await post(hot.key, { now: { temp: 33.5 } }); await sleep(1500); await post(hot.key, { now: { temp: 27 } }); await sleep(4000); await post(back, { state: { door: 'open' } }); await sleep(2000);
  await page.getByRole('navigation').getByRole('link', { name: '見わたす', exact: true }).click(); const told = page.locator('section').filter({ has: page.getByRole('heading', { name: '知らせ', exact: true }) }).first(); await told.getByText('開いたまま').waitFor(); await told.screenshot({ path: join(out, 'told.png') });
} finally { for (const d of lines) d.stop?.(); await browser?.close(); stopAll(); }
process.exit(process.exitCode ?? 0);
