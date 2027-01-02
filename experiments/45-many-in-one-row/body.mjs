// Check 45: what HubShip itself reads and writes, before and after many records share a row. Run in a copy made by ../43-rows-read/prepare.py:
//   node body.mjs rows | sum | many [devices]        move <the folder of a copy of the form before> [days]: its data, opened by this one
import { start, post, stopAll, sleep } from './test/local.mjs';
const MIN = 60_000, now = Math.floor(Date.now() / MIN) * MIN, what = process.argv[2], iso = (t) => new Date(t).toISOString();
const ready = async (o) => { const hub = await (await start(o)).open(); hub.take = async () => (await fetch(hub.console + 'api/debug/take')).json(); return hub; };
const say = async (hub, words, f, each = 1) => { await hub.take(); const t = performance.now(), r = await f(), ms = performance.now() - t, x = await hub.take(); console.log(words.padEnd(52), `read ${x.read / each}  written ${x.written / each}  ${(ms / each).toFixed(1)} ms`, r ?? ''); };
const fill = async (url, days, step, v) => { for (let k = days * 1440 / step; k > 0;) { const list = []; for (let i = 0; i < 2000 && k > 0; i++, k--) list.push({ time: iso(now - k * step * MIN), data: { temp: 20 + v + (k % 50) / 10, humidity: 40 + (k % 20), battery: 88 } }); const r = await post(url, list); if (r.status >= 300) throw new Error(JSON.stringify(r)); } };
const size = async (hub, path) => { const r = await fetch(hub.console + 'api/' + path); let n = 0; for await (const p of r.body) n += p.length; return `${r.status} ${Math.round(n / 1024)} KB`; };
try {
  if (what === 'rows') {
    const hub = await ready(); await hub.call('options', { zone: 'Asia/Tokyo' }); const own = []; for (let d = 0; d < 5; d++) own.push((await post(hub.connect, { id: 'd' + d })).data.url + '/climate'); for (const [v, u] of own.entries()) await fill(u, 30, 1, v);
    await post(own[0], { temp: 1 }); await say(hub, 'one record, no time', async () => { for (let i = 0; i < 20; i++) await post(own[0], { temp: i, humidity: 40, battery: 88 }); }, 20);
    await say(hub, 'one record, with its time', async () => { for (let i = 0; i < 20; i++) await post(own[1], [{ time: iso(now + i * 1000), data: { temp: i, humidity: 40, battery: 88 } }]); }, 20);
    await say(hub, '60 together', () => post(own[2], Array.from({ length: 60 }, (_, i) => ({ time: iso(now + i * 1000), data: { temp: i } }))).then(() => undefined)); await say(hub, 'one that is five days late', () => post(own[3], [{ time: iso(now - 5 * 86_400_000 + 30_000), data: { temp: 1 } }]).then(() => undefined));
    for (const p of ['home?first=1', 'channels', 'devices']) await say(hub, p, () => size(hub, p)); for (const p of ['channels/climate/csv?hours=1', 'channels/climate/csv?hours=720', `channels/climate/csv?hours=720&where=${encodeURIComponent('temp>24')}`]) await say(hub, p, () => size(hub, p));
  }
  if (what === 'sum') { // a summary made, and a year of them looked at
    const hub = await ready(), own = []; await hub.call('options', { zone: 'Asia/Tokyo' }); for (let d = 0; d < 5; d++) own.push((await post(hub.connect, { id: 'd' + d })).data.url); for (const [v, u] of own.entries()) await fill(u + '/climate', 3, 1, v);
    for (const every of ['hour', 'day']) { await hub.call('automations', { name: every, when: { on: 'time', every, at: '00:10' }, then: [{ do: 'sum', channel: 'climate', every, fields: ['temp', 'humidity'], how: ['avg', 'max', 'min'], into: 'by_' + every }] }); const a = (await hub.get('automations')).automations.find((x) => x.name === every); await say(hub, `summary by ${every}, 5 devices`, async () => { await hub.call(`automations/${a.id}/run`, {}); }); await say(hub, `  once more`, async () => { await hub.call(`automations/${a.id}/run`, {}); }); }
    console.log((await (await fetch(hub.console + 'api/channels/by_day/csv?hours=100')).text()).split('\r\n').slice(0, 2)); const one = (i) => ({ temp_avg: 20.123456789 + (i % 9), temp_max: 25.1, temp_min: 18.2, humidity_avg: 45.987654321, humidity_max: 60, humidity_min: 40 });
    for (const u of own) for (let k = 8760; k > 0; k -= 2000) await post(u + '/year_hour', Array.from({ length: Math.min(k, 2000) }, (_, i) => ({ time: iso(now - (k - i) * 60 * MIN), data: one(i) }))); await say(hub, 'a year by hour, 5 devices, csv', () => size(hub, 'channels/year_hour/csv?hours=8760'));
  }
  if (what === 'many') {
    const hub = await ready(), N = Number(process.argv[3] ?? 1000), own = []; for (let d = 0; d < N; d++) own.push((await post(hub.connect, { id: 'd' + d })).data.url + '/climate'); for (const [v, u] of own.entries()) await fill(u, 8, 10, v % 5); console.log(N, 'devices,', N * 1152, 'records');
    await say(hub, 'csv, 24 hours', () => size(hub, 'channels/climate/csv?hours=24')); await say(hub, 'csv, 1 hour', () => size(hub, 'channels/climate/csv?hours=1')); await say(hub, 'home', () => size(hub, 'home?first=1')); await say(hub, 'one record', () => post(own[7], { temp: 1 }).then(() => undefined)); await say(hub, 'csv, 8 days', () => size(hub, 'channels/climate/csv?hours=192'));
  }
  if (what === 'move') {
    const before = await import(process.argv[3] + '/test/local.mjs'), days = Number(process.argv[4] ?? 30), a = await (await before.start()).open(), own = []; await a.call('options', { zone: 'Asia/Tokyo' }); for (let d = 0; d < 5; d++) own.push((await before.post(a.connect, { id: 'd' + d })).data.url + '/climate'); for (const [v, u] of own.entries()) await fill(u, days, 1, v);
    const csv = async (o) => (await (await fetch(o.console + `api/channels/climate/csv?hours=${days * 24 + 24}`)).text()), was = await csv(a); await a.stop(); const t = performance.now(), b = await start({ store: a.store }); b.console = a.console.replace(a.origin, b.origin);
    await fetch(b.console + 'api/debug/take').then((r) => r.json()).then((x) => console.log(`${days * 7200} records: answers after ${Math.round(performance.now() - t)} ms, read ${x.read} written ${x.written}`)); let n = 0; for (;;) { const is = await csv(b); n++; if (is === was) break; if (n > 60) throw new Error(`not the same: ${was.length} ${is.length}`); await post(own[0].replace(a.origin, b.origin), [{ time: iso(now - 60 * MIN), data: { temp: 20 + 0 + (60 % 50) / 10, humidity: 40, battery: 88 } }]); await sleep(300); }
    console.log(`everything is there after ${Math.round(performance.now() - t)} ms (asked ${n} times)`); await fetch(b.console + 'api/debug/take').then((r) => r.json()).then((x) => console.log(`read ${x.read} written ${x.written}`)); before.stopAll();
  }
} catch (e) { console.error(e); process.exitCode = 1; } finally { stopAll(); await sleep(500); process.exit(); }
