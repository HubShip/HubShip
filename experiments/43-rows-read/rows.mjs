import { start, post, stopAll, sleep } from './test/local.mjs';
const hub = await (await start()).open(), take = async () => (await fetch(hub.console + 'api/debug/take')).json(), sql = async (q, ...args) => { const t = performance.now(), r = await (await fetch(hub.console + 'api/debug/sql', { method: 'POST', headers: { Origin: hub.origin }, body: JSON.stringify({ sql: q, args }) })).json(); return { ...r, ms: Math.round(performance.now() - t) }; };
await hub.call('options', { zone: 'Asia/Tokyo' });
const N = 5, MIN = 60000, now = Math.floor(Date.now() / MIN) * MIN, own = [];
for (let d = 0; d < N; d++) { const r = await post(hub.connect, { id: 'dev' + d, model: 'x', version: '1' }); own.push(r.data.url); }
const t0 = performance.now();
for (let d = 0; d < N; d++) for (let k = 30; k > 0; k--) { const list = []; for (let m = 0; m < 1440; m++) { const time = now - k * 86400000 + m * MIN; list.push({ time: new Date(time).toISOString(), data: { temp: Number((20 + 5 * Math.sin(time / 1.4e7) + d + Math.random()).toFixed(2)), humidity: 40 + (m % 20), battery: 88 } }); } await post(`${own[d]}/climate`, list); }
console.log('loaded', N * 30 * 1440, Math.round(performance.now() - t0) + 'ms');
await take();
const api = async (path) => { await take(); const t = performance.now(), r = await fetch(hub.console + 'api/' + path), b = (await r.arrayBuffer()).byteLength, ms = Math.round(performance.now() - t), x = await take(); console.log(path.padEnd(60), 'read', x.read, 'written', x.written, 'KB', Math.round(b / 1024), 'ms', ms); return x; };
const ids = (await hub.get('devices')).devices.map((d) => d.id);
for (const p of ['state', 'home', 'cards', 'channels', 'devices', 'notices', 'usage']) await api(p);
for (const p of ['hour', 'today', 'week', 'month']) { await api(`channels/climate/graph?period=${p}`); await api(`channels/climate/graph?period=${p}&device=${ids[0]}`); }
await api('channels/climate/records?period=today'); await api('channels/climate/records?period=month&where=temp%3E1000'); await api(`channels/climate/csv?period=month&device=${ids[0]}`);
// summaries
const c = (await sql('SELECT 1')).rows; console.log('---- sql');
const from = now - 30 * 86400000, show = async (w, q, ...a) => console.log(w.padEnd(46), JSON.stringify(await sql(q, ...a)));
await show('one device, 30 days, all', 'SELECT time, data FROM record WHERE channel = 1 AND device = 1 AND time >= ?', from);
await show('same, filtered in SQL (temp > 1000)', "SELECT time, data FROM record WHERE channel = 1 AND device = 1 AND time >= ? AND data->>'temp' > 1000", from);
await show('same, added up by hour in SQL', "SELECT time/3600000 h, count(*), avg(data->>'temp'), min(data->>'temp'), max(data->>'temp') FROM record WHERE channel = 1 AND device = 1 AND time >= ? GROUP BY h", from);
await show('same, only every 10th minute by time', 'SELECT time FROM record WHERE channel = 1 AND device = 1 AND time >= ? AND time % 600000 = 0', from);
await show('newest one', 'SELECT time, data FROM record WHERE channel = 1 AND device = 1 ORDER BY time DESC LIMIT 1');
await sql('CREATE TABLE sumhour (channel INTEGER, device INTEGER, hour INTEGER, data TEXT, PRIMARY KEY (channel, device, hour)) WITHOUT ROWID');
await show('hours made and written, one device', "INSERT INTO sumhour SELECT channel, device, time/3600000 h, json_object('n', count(*), 'avg', avg(data->>'temp'), 'min', min(data->>'temp'), 'max', max(data->>'temp')) FROM record WHERE channel = 1 AND device = 1 AND time >= ? GROUP BY h", from);
await show('30 days out of the hours', 'SELECT * FROM sumhour WHERE channel = 1 AND device = 1');
await show('one hour, read again and written', "INSERT OR REPLACE INTO sumhour SELECT channel, device, time/3600000 h, json_object('n', count(*), 'avg', avg(data->>'temp')) FROM record WHERE channel = 1 AND device = 1 AND time >= ? AND time < ? GROUP BY h", now - 7200000 - (now % 3600000), now - 3600000 - (now % 3600000));
console.log('---- one record sent');
const send = async (w, body = { temp: 21, humidity: 40, battery: 88 }) => { await post(`${own[0]}/climate`, body); await take(); let rd = 0, wr = 0; for (let i = 0; i < 20; i++) { await post(`${own[0]}/climate`, body); } const x = await take(); console.log(w.padEnd(40), 'written', x.written / 20, 'read', x.read / 20); };
await send('as it is'); await send('one field', { temp: 21 }); await send('twenty fields', Object.fromEntries([...Array(20)].map((_, i) => ['f' + i, i])));
await hub.call('channels/climate', { process: [{ do: 'remove', field: 'battery' }] }); await send('a field removed on arrival');
await hub.call('channels/climate', { process: [{ do: 'calc', field: 'f', is: 'temp * 1.8 + 32' }] }); await send('calculated on arrival');
await hub.call('channels/climate', { process: [{ do: 'drop', if: { field: 'temp', op: '>', value: 20 } }] }); await send('thrown away on arrival');
await hub.call('channels/climate', { process: [] });
const ten = [...Array(10)].map((_, i) => ({ time: new Date(now + 1000 * i).toISOString(), data: { temp: 20 + i } })); await take(); await post(`${own[0]}/climate`, ten); const x = await take(); console.log('ten records in one sending', x.written, x.read);
console.log('usage view says', JSON.stringify((await hub.get('usage')).today));
stopAll(); await sleep(500); process.exit(0);
