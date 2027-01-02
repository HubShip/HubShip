// The logs in a real browser: the list, the graph, marking a part, the title and the notes, and one that grows while it is looked at.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';
import { post, sleep, start, stopAll, until } from './local.mjs';
let hub, browser, page; const SHOTS = process.env.SHOTS, shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }); };
before(async () => { hub = await (await start()).open(); browser = await chromium.launch({ channel: 'chrome' }); page = await (await browser.newContext({ locale: process.env.LANG_ ?? 'en', viewport: { width: 1180, height: 800 }, deviceScaleFactor: 1 })).newPage(); page.on('pageerror', (e) => { throw e; }); });
after(async () => { await browser.close(); stopAll(); });
const device = async (id) => (await post(hub.connect, { id })).data.url, bytes = async (url, body) => (await fetch(url, { method: 'POST', body, headers: { 'Content-Type': 'application/octet-stream' } })).json();

test('a slow log: in the list, its graph, and what a person writes to it', async () => {
  const url = await device('roaster'), lines = (a, b) => Array.from({ length: b - a }, (_, i) => `${a + i},${(200 - 110 * Math.exp(-(a + i) / 300) - 60 * Math.exp(-(a + i) / 40)).toFixed(1)},${((a + i) % 200) < 120 ? 60 : 80}\n`).join('');
  const { log } = (await post(`${url}/logs/roast`, { title: 'Roast 12', unit: 's', fields: [{ name: 'temp', unit: '°C' }, { name: 'fan', unit: '%' }], data: lines(0, 300) })).data;
  await page.goto(`${hub.console}#/logs`); await page.waitForSelector('a[href="#/logs/roast"]'); await shot('logs-categories'); await page.click('a[href="#/logs/roast"]'); await page.waitForSelector(`a[href="#/logs/roast/${log}"]`); await shot('logs-list'); await page.click(`a[href="#/logs/roast/${log}"]`); await page.waitForSelector('.traces svg'); assert.equal(await page.locator('.traces svg').count(), 2);
  await post(`${url}/logs/roast/${log}`, { data: lines(300, 720), end: true }); await page.waitForFunction(() => document.querySelector('.soft')?.parentElement && /720 × 2/.test(document.body.textContent)); await shot('logs-roast');
  await page.fill('section .field input', 'Roast 12, Ethiopia'); await page.fill('textarea', 'success: first crack at 9:10'); await page.click('section button.main'); await until(async () => (await hub.get(`log/${log}`)).note === 'success: first crack at 9:10');
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('text=/CSV/')]); const csv = await (await import('node:fs/promises')).readFile(await d.path(), 'utf8'); assert.match(csv, /^\uFEFFs,temp \(°C\),fan \(%\)\r\n0,30,60\r\n/); assert.equal(csv.trim().split("\r\n").length, 721);
});
test('a log of 8 MB with six values, 1,000 times a second: how long the browser takes, and marking a part', async () => {
  const url = await device('robot'), ROW = 16, N = 499_000, f = ['ax', 'ay', 'az'].map((name) => ({ name, unit: 'g', scale: 1 / 8192 })).concat(['gx', 'gy', 'gz'].map((name) => ({ name, unit: 'dps', scale: 1 / 16.4 })));
  const { log } = (await post(`${url}/logs/robot`, { title: 'Robot, 1 kHz', unit: 'us', form: 'i16', fields: f })).data; let at = 0;
  for (let i = 0; i < N; i += 50_000) { const n = Math.min(50_000, N - i), b = Buffer.alloc(n * ROW); for (let k = 0; k < n; k++) { const t = (i + k) / 1000, p = k * ROW; b.writeUInt32LE((i + k) * 1000, p); for (let j = 0; j < 6; j++) b.writeInt16LE(Math.round(3000 * Math.sin(t * (j + 1) / 9) + 2000 * Math.sin(t * 40 + j) * (t % 60 < 8) + 300 * Math.sin(k * 12.9898 * (j + 3)) + (j === 2 ? 8192 : 0)), p + 4 + j * 2); } at = (await bytes(`${url}/logs/robot/${log}`, b)).bytes; }
  assert.equal(at, N * ROW); await page.goto('about:blank'); const from = Date.now(); await page.goto(`${hub.console}#/logs/robot/${log}`); await page.waitForSelector('.traces svg'); console.log(`opened in ${Date.now() - from} ms`); await shot('logs-robot');
  const box = await page.locator('.traces svg').first().boundingBox(), drag = async (a, b) => { await page.mouse.move(box.x + box.width * a, box.y + 80); await page.mouse.down(); await page.mouse.move(box.x + box.width * (a + b) / 2, box.y + 80); await page.mouse.move(box.x + box.width * b, box.y + 80); const t = Date.now(); await page.mouse.up(); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); return Date.now() - t; };
  console.log(`marked in ${await drag(0.4, 0.5)} ms`); console.log(`again in ${await drag(0.3, 0.31)} ms`); await shot('logs-robot-part'); assert.match(await page.locator('.traces svg').first().textContent(), /us/);
  await page.click('text=/whole period|期間の全体/'); await sleep(100); await page.setViewportSize({ width: 390, height: 800 }); await page.reload(); await page.waitForSelector('.traces svg'); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390); await shot('logs-phone');
});
test('a longer log: the first 8 MB, then more when it is asked for; the CSV holds all of it', async () => {
  await page.setViewportSize({ width: 1180, height: 800 }); const url = await device('long'), { log } = (await post(`${url}/logs/long`, { title: 'Long', unit: 'ms', form: 'f32', fields: ['v'] })).data, N = 2_500_000;
  for (let i = 0; i < N; i += 250_000) { const d = Buffer.alloc(250_000 * 8); for (let k = 0; k < 250_000; k++) { d.writeUInt32LE(i + k, k * 8); d.writeFloatLE(Math.sin((i + k) / 50_000), k * 8 + 4); } await bytes(`${url}/logs/long/${log}`, d); }
  await page.goto('about:blank'); await page.goto(`${hub.console}#/logs/long/${log}`); await page.waitForSelector('.traces svg'); const facts = async () => (await page.locator('.soft').allTextContents()).find((x) => /×/.test(x)); assert.match(await facts(), /1,000,000 × 1 .* 8\.0\sMB \/ 20\.0\sMB/); await shot('logs-long');
  const more = page.getByRole('button', { name: /Open more|続きを開く/ }); await more.click(); await until(async () => /2,000,000 × 1/.test(await facts())); await more.click(); await until(async () => /2,500,000 × 1 .* 20\.0\sMB$/.test((await facts()).replace(/ · (recording|測定中)$/, ''))); assert.equal(await more.isVisible(), false);
  await page.goto('about:blank'); await page.goto(`${hub.console}#/logs/long/${log}`); await more.waitFor(); const [d] = await Promise.all([page.waitForEvent('download'), page.click('text=/CSV/')]), csv = await (await import('node:fs/promises')).readFile(await d.path(), 'utf8'); assert.equal(csv.split('\r\n').length, N + 2); assert.match(csv.slice(-60), /\r\n2499999,-?[\d.]+\r\n$/);
});
