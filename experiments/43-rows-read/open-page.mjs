import { start, post, stopAll, sleep } from './test/local.mjs';
import { chromium } from 'playwright-core';
const hub = await (await start()).open(), take = async () => (await fetch(hub.console + 'api/debug/take')).json();
await hub.call('options', { zone: 'Asia/Tokyo' });
const N = 5, MIN = 60000, now = Math.floor(Date.now() / MIN) * MIN, own = [];
for (let d = 0; d < N; d++) own.push((await post(hub.connect, { id: 'dev' + d, model: 'x', version: '1' })).data.url);
for (let d = 0; d < N; d++) for (let k = 30; k >= 0; k--) { const list = []; for (let m = 0; m < 1440; m++) { const time = now - k * 86400000 + m * MIN; if (time < now) list.push({ time: new Date(time).toISOString(), data: { temp: 20 + d + (m % 10) / 10, humidity: 40 + (m % 20), battery: 88 } }); } if (list.length) await post(`${own[d]}/climate`, list); }
await hub.call('cards', { title: 'today', channel: 'climate', fields: ['temp'], period: 'today' }); await hub.call('cards', { title: 'month', channel: 'climate', fields: ['temp'], period: 'month' });
const b = await chromium.launch({ channel: 'chrome' }), page = await b.newPage(); let reqs = [], bytes = 0; page.on('response', async (r) => { const u = new URL(r.url()); reqs.push(u.pathname.split('/').slice(2).join('/') || '(page)'); try { bytes += (await r.body()).length; } catch { /* */ } });
const sum = (l) => Object.entries(l.reduce((o, x) => { const k = x.replace(/^(GET|POST) /, '').replace(/cards\/\d+\/graph\?(\w+)/, 'graph $1'); o[k] = (o[k] ?? 0) + 1; return o; }, {})).map(([k, n]) => `${k}×${n}`).join(', ');
await take(); const t = performance.now(); await page.goto(hub.console); await page.waitForSelector('.graph'); await page.waitForTimeout(1500);
let x = await take(); console.log('OPEN: requests to the Worker', reqs.length, '|', sum(reqs), '| KB', Math.round(bytes / 1024), '| rows read', x.read, 'written', x.written);
reqs = []; bytes = 0; await page.reload(); await page.waitForSelector('.graph'); await page.waitForTimeout(1500); x = await take(); console.log('OPEN AGAIN:', reqs.length, '|', sum(reqs), '| KB', Math.round(bytes / 1024), '| rows read', x.read);
reqs = []; bytes = 0; const s = 62; for (let i = 0; i < s / 2; i++) { await post(`${own[i % N]}/climate`, { temp: 21, humidity: 40, battery: 88 }); await sleep(2000); }
x = await take(); console.log(`LEFT OPEN ${s}s, ${s / 2} records came:`, reqs.length, 'requests |', sum(reqs), '| KB', Math.round(bytes / 1024), '| rows read', x.read);
console.log('usage view', JSON.stringify((await hub.get('usage')).today));
await b.close(); stopAll(); await sleep(400); process.exit(0);
