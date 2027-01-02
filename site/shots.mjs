// The pictures of the screen, taken from the real console with sample data: node site/shots.mjs (needs Chrome)
//   docs/guide/img/  view, view-phone: the first page   told: notifications   devices: the list   (x.png is English, x.ja.png Japanese)
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { post, sleep, start, stopAll } from '../test/local.mjs';
const out = join(dirname(fileURLToPath(import.meta.url)), '../docs/guide/img'), HOUR = 3_600_000, ZONE = 'Asia/Tokyo'; mkdirSync(out, { recursive: true });
const SAY = {
  en: { name: 'Our greenhouses', one: 'Greenhouse 1', two: 'Greenhouse 2', fan1: 'Fan 1', fan2: 'Fan 2', door: 'Back door', screen: 'Packing room screen', house1: 'house 1', house2: 'house 2', fan: 'fan', packing: 'packing room', temp: 'Temperature', humidity: 'Humidity', card: 'Yesterday in the greenhouses', hot: 'Greenhouse is hot', hotText: '{device}: {temp} degrees', back: '{device}: back to normal, {temp} degrees', left: 'Back door', leftText: 'It is still open' },
  ja: { name: 'うちのハウス', one: '1号ハウス', two: '2号ハウス', fan1: '1号ハウスの換気扇', fan2: '2号ハウスの換気扇', door: '裏口の扉', screen: '出荷場の画面', house1: '1号ハウス', house2: '2号ハウス', fan: '換気扇', packing: '出荷場', temp: '温度', humidity: '湿度', card: 'きのうのハウス', hot: 'ハウスが暑い', hotText: '{device}が {temp} 度です', back: '{device}は治まりました（{temp} 度）', left: '裏口の扉', leftText: '開いたままです' },
};
const browser = await chromium.launch({ channel: 'chrome' });
async function take(lang) {
  const t = SAY[lang], ext = lang === 'en' ? '' : '.' + lang, hub = await (await start()).open(), now = Date.now(); await hub.call('options', { zone: ZONE }); await hub.call('look', { name: t.name });
  const connect = `${hub.origin}/${(await hub.get('connections')).connect[0].url}`, lines = [];
  const join1 = async (id, name, tags, version) => { const d = (await post(connect, { id, model: 'board', version })).data, { id: n } = (await hub.get('devices')).devices.find((x) => x.identifier === id); await hub.call('devices/' + n, { name, tags }); lines.push(new WebSocket(d.url.replace(/^http/, 'ws'))); return d.url; };
  const a = await join1('a1', t.one, [t.house1], '1.2'), b = await join1('a2', t.two, [t.house2], '1.2'); await join1('b1', t.fan1, [t.house1, t.fan], '1.0'); await join1('b2', t.fan2, [t.house2, t.fan], '1.0'); const door = await join1('c1', t.door, [t.packing], '1.1'); await join1('d1', t.screen, [t.packing], '2.0');
  // From the evening before yesterday to now, every ten minutes: cold at dawn, warm after noon.
  const at = (peak, low, i, ms) => { const h = ((ms + 9 * HOUR) / HOUR) % 24, sun = Math.max(0, Math.sin(((h - 7) / 11) * Math.PI)) * (h > 7 && h < 18 ? 1 : 0); const night = h >= 18 ? (31 - h) / 13 : h < 7 ? (7 - h) / 13 : (h - 7) / 11; return +(low + night * 5 + sun * (peak - low) + Math.sin(i * 1.9) * 0.3).toFixed(1); };
  for (const [url, peak, low] of [[a, 31, 3], [b, 26, 2]]) await post(url + '/climate', Array.from({ length: 290 }, (_, i) => { const ms = now - (289 - i) * HOUR / 6, temp = at(peak, low, i, ms); return { time: new Date(ms).toISOString(), data: { temp, humidity: Math.round(88 - temp * 1.3) } }; }));
  await hub.call('channels/climate', { fields: { temp: { label: t.temp, unit: '°C' }, humidity: { label: t.humidity, unit: '%' } } }); await hub.call('cards', { title: t.card, channel: 'climate', fields: ['temp'], period: 'yesterday' }); await sleep(600);
  const open = async (w, h) => { const p = await (await browser.newContext({ locale: lang === 'ja' ? 'ja-JP' : 'en-US', timezoneId: ZONE, viewport: { width: w, height: h }, deviceScaleFactor: w < 500 ? 2 : 1.5 })).newPage(); return p; };
  const go = async (p, hash) => { await p.goto('about:blank'); await p.goto(hub.console.split('#')[0] + '#/' + hash); await p.waitForLoadState('networkidle').catch(() => {}); await p.evaluate(() => document.fonts.ready); await sleep(500); };
  const wide = await open(1000, 985), phone = await open(390, 780); await go(wide, 'dashboard'); await wide.screenshot({ path: join(out, `view${ext}.png`) }); await go(phone, 'dashboard'); await phone.screenshot({ path: join(out, `view-phone${ext}.png`) });
  await go(wide, 'devices'); await wide.locator('section').first().screenshot({ path: join(out, `devices${ext}.png`) });
  await hub.call('automations', { name: t.hot, when: { on: 'state', channel: 'climate' }, if: { all: [{ field: 'temp', op: '>', value: 32 }] }, then: [{ do: 'notify', text: t.hotText }], back: [{ do: 'notify', text: t.back }] }); await hub.call('automations', { name: t.left, when: { on: 'record', channel: 'door' }, then: [{ do: 'notify', text: t.leftText }] });
  for (const [url, v] of [[a + '/climate', { temp: 33.5, humidity: 44 }], [a + '/climate', { temp: 29.8, humidity: 49 }], [door + '/door', { open: true }]]) { await post(url, v); await sleep(1500); }
  await go(wide, 'notifications'); await wide.locator('section', { has: wide.locator('td time') }).screenshot({ path: join(out, `told${ext}.png`) }); for (const l of lines) l.close();
}
try { await Promise.all([take('en'), take('ja')]); } finally { await browser.close(); stopAll(); }
