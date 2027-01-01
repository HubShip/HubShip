// Takes the pictures of the guide (docs/guide/img/): the product on this machine, with a made-up day of values.
//   node tools/shots.mjs       in English: view.png, view-phone.png, told.png, devices.png, shop.png
//   node tools/shots.mjs ja    in Japanese: view.ja.png and the others
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { Device } from '../test/earlier/device.js';
import { VIEW, WORDS } from '../core/src/screen/words.js';
import { CODE, DOOR, install, sleep, stopAll } from '../test/local.mjs';

const en = process.argv[2] !== 'ja', t = WORDS[en ? 'en' : 'ja'], locale = en ? 'en-GB' : 'ja-JP';
/** What the user of the pictures wrote: Japanese, or its English. */
const w = (ja, english) => en ? english : ja;
const out = join(dirname(fileURLToPath(import.meta.url)), '../docs/guide/img'), file = (name) => join(out, `${name}${en ? '' : '.ja'}.png`), PORT = 8941, base = `http://localhost:${PORT}/${DOOR}/`;
mkdirSync(out, { recursive: true });
let browser, back; const lines = [];
try {
  await install(PORT);
  browser = await chromium.launch({ channel: 'chrome', headless: true, env: { ...process.env, LANGUAGE: en ? 'en_GB' : 'ja' } }); // the field of a date speaks the language of the browser
  const context = await browser.newContext({ locale, timezoneId: 'Asia/Tokyo', viewport: { width: 1000, height: 640 } }), page = await context.newPage();
  const cdp = await context.newCDPSession(page); await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  await page.goto(`${base}#setup=${CODE}`); await page.getByRole('button', { name: t.first }).click(); await page.getByRole('heading', { name: t.welcome }).waitFor();
  const api = (path, body) => page.evaluate(async ([p, b]) => { const r = await fetch('api/' + p, b ? { method: 'POST', body: JSON.stringify(b) } : {}); if (!r.ok) throw new Error(await r.text()); return r.json(); }, [path, body]);
  const ns = 'namespaces/' + (await api('state')).namespaces[0].id, post = (key, body) => fetch(`http://localhost:${PORT}/${key}`, { method: 'POST', body: JSON.stringify(body) }).then((r) => { if (!r.ok) throw new Error(String(r.status)); });
  // Two houses, yesterday and today: cool at night, warm after noon, the first one warmer.
  const now = Date.now(), hour = (ago) => ((now - ago * 1000) / 3_600_000 + 9) % 24, warm = (h) => Math.max(0, Math.sin(((h - 7) / 13) * Math.PI));
  for (const [name, tags, low, high, state] of [[w('1号ハウスの温度計', 'House 1 thermometer'), [w('1号ハウス', 'House 1')], 14, 19, { battery: 'ok' }], [w('2号ハウスの温度計', 'House 2 thermometer'), [w('2号ハウス', 'House 2')], 13, 14, { battery: 'ok' }], [w('1号ハウスの換気扇', 'House 1 fan'), [w('1号ハウス', 'House 1'), w('換気扇', 'fan')], 0, 0, { fan: 'on' }], [w('2号ハウスの換気扇', 'House 2 fan'), [w('2号ハウス', 'House 2'), w('換気扇', 'fan')], 0, 0, { fan: 'off' }], [w('出荷場の画面', 'Packing shed screen'), [w('画面', 'screen')], 0, 0, { page: 'today' }], [w('裏口の扉', 'Back door'), [w('出荷場', 'shed')], 0, 0, { door: 'closed' }]]) {
    const { key } = await api(`${ns}/devices`, { name, tags });
    if (high) for (let end = 0; end < 40; end += 5) { // a few hours in one message
      const ago = Array.from({ length: 30 }, (_, i) => Math.round((end + 5) * 3600 - i * 600)).filter((a) => a > 60);
      await post(key, { rows: { ago, temp: ago.map((a, i) => Math.round((low + high * warm(hour(a)) + Math.sin(i * 1.7) * 0.25) * 10) / 10) } });
    }
    if (name === w('裏口の扉', 'Back door')) { back = key; await post(key, { state }); continue; }
    const d = new Device(`ws://localhost:${PORT}/${key}`); d.state(state); d.start(); lines.push(d);
  }
  await sleep(4000);
  await page.getByRole('navigation').getByRole('link', { name: t.tabDevices, exact: true }).click(); await page.getByRole('link', { name: w('出荷場の画面', 'Packing shed screen') }).waitFor(); await sleep(1000);
  await page.locator('section').filter({ has: page.getByRole('heading', { name: t.tabDevices, exact: true }) }).first().screenshot({ path: file('devices') });
  await page.goto(`${base}view/`); await page.locator('svg.graph').first().waitFor(); await page.getByRole('button', { name: VIEW[en ? 'en' : 'ja'].yesterday, exact: true }).click(); await sleep(2000);
  await page.screenshot({ path: file('view'), fullPage: true });
  // The same on a phone: one house, yesterday. A tab of the same browser, so already signed in.
  const seen = page.url(), phone = await (await browser.newContext({ locale, timezoneId: 'Asia/Tokyo', viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, storageState: await context.storageState() })).newPage();
  await phone.goto(seen); await phone.locator('svg.graph').first().waitFor(); await sleep(2000); await phone.screenshot({ path: file('view-phone') }); await phone.context().close();
  await page.goto(base); await page.getByRole('navigation').waitFor();
  // The screen in a shop: a browser that is a device (<key>/screen).
  const shop = await api(`${ns}/devices`, { name: w('店の画面', 'Shop screen'), tags: [w('店の画面', 'shop screens')] }), first = w('駅前店', 'Station');
  for (const [name, guests] of [[first, 128], [w('本店', 'Main Street'), 96], [w('港店', 'Harbour'), 74]]) { const { key } = await api(`${ns}/devices`, { name, tags: [w('店', 'shops')] }); await post(key, { now: { guests } }); }
  await api(`${ns}/boards`, { name: w('きょうの来店', 'Visitors today'), point: 'guests', of: [w('店', 'shops')], to: [w('店の画面', 'shop screens')], order: 'high' });
  const wall = await (await browser.newContext({ locale, timezoneId: 'Asia/Tokyo', viewport: { width: 1000, height: 560 } })).newPage();
  await wall.goto(`http://localhost:${PORT}/${shop.key}/screen`); await wall.getByText(first).waitFor(); await sleep(1500); await wall.screenshot({ path: file('shop') });
  // What is told: two Workflows, one that began and one that is over.
  const hot = await api(`${ns}/devices`, { name: w('育苗ハウス', 'Seedling house'), tags: [w('育苗', 'seedlings')] });
  await api(`${ns}/flows`, { name: w('暑い', 'Hot'), when: { of: hot.id, point: 'temp', above: 32, calm: '1s' }, steps: [{ notify: { text: w('{{device}}が暑い: {{value}} 度', '{{device}} is hot: {{value}}°C') } }], after: [{ notify: { text: w('{{dataset}}は、治まりました', '{{dataset}} is back to normal') } }] });
  await api(`${ns}/flows`, { name: w('開けっぱなし', 'Left open'), when: { of: [w('出荷場', 'shed')], state: 'door', is: 'open' }, steps: [{ notify: { text: w('{{device}}が、開いたまま', '{{device}} is still open') } }] });
  await post(hot.key, { now: { temp: 33.5 } }); await sleep(1500); await post(hot.key, { now: { temp: 27 } }); await sleep(4000); await post(back, { state: { door: 'open' } }); await sleep(2000);
  await page.getByRole('navigation').getByRole('link', { name: t.tabHome, exact: true }).click(); const told = page.locator('section').filter({ has: page.getByRole('heading', { name: t.notices, exact: true }) }).first(); await told.getByText(w('開いたまま', 'still open')).waitFor(); await told.screenshot({ path: file('told') });
} finally { for (const d of lines) d.stop?.(); await browser?.close(); stopAll(); }
process.exit(process.exitCode ?? 0);
