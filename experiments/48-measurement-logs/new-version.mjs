// a log on a line while HubShip gets a new version: when is the line cut, what is kept, and does the log know that it is over
import { post, start, sleep } from '../../test/local.mjs';
const hub = await (await start()).open(), url = (await post(hub.connect, { id: 'zz-check-cut' })).data.url, ws = new WebSocket(url.replace(/^http/, 'ws')), got = []; let cut = null, answered = 0, sent = 0, log = null; const from = Date.now();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.n === 1) log = m.log; if (m.n > 1) { if (m.status === 200) answered++; else console.log(m); } }; ws.onclose = (e) => { cut = [e.code, e.reason]; };
await sleep(1000); ws.send(JSON.stringify({ n: 1, log: { title: 'zz cut', unit: 's', fields: ['v'] } })); while (!log) await sleep(50); console.log('writing'); let fresh = null; const css0 = await (await fetch(hub.console)).text(); const look = async () => { const js = await (await fetch(hub.console)).text(); if (js !== css0 && !fresh) { fresh = Date.now(); console.log('the new version answers after', Math.round((fresh - from) / 1000), 's'); } };
while (!cut && Date.now() - from < 280_000 ) { ws.send(JSON.stringify({ n: sent + 2, log, data: `${sent},${sent}` })); sent++; if (sent % 8 === 0) look().catch(() => {}); await sleep(500); }
console.log('cut', JSON.stringify(cut), 'after', Math.round((Date.now() - from) / 1000), 's; sent', sent, 'answered', answered);
for (const s of [0, 3, 10]) { await sleep(s * 1000); const l = await hub.get(`logs/${log}`); console.log(`${s} s later: going ${l.going}, over ${l.over}, rows up to ${l.upto}`); }
await hub.call(`logs/${log}/remove`, {}); const d = (await hub.get('devices')).devices.find((x) => x.identifier === 'zz-check-cut'); await hub.call(`devices/${d.id}/remove`, {}); process.exit(0);
