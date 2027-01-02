// Check 47: rows read and written when values are corrected, a table is made, and something is moved from the dashboard.
// node rows.mjs <devices> <minutes> <days>, in a copy made by 43-rows-read/prepare.py
import { start, post, stopAll, until } from './test/local.mjs';
const MIN = 60_000, DAY = 1440 * MIN, [N, STEP, DAYS] = process.argv.slice(2).map(Number), now = Math.floor(Date.now() / MIN) * MIN, iso = (t) => new Date(t).toISOString();
const hub = await (await start()).open(), take = async () => (await fetch(hub.console + 'api/debug/take')).json(), out = [];
const say = async (words, f) => { await take(); const t = performance.now(), r = await f(), ms = performance.now() - t, x = await take(); out.push(`${words.padEnd(52)} read ${String(x.read).padStart(6)}  written ${String(x.written).padStart(5)}  ${ms.toFixed(0).padStart(5)} ms  ${r ?? ''}`); };
try {
  const l = [{ hubship: 3, version: '0.1.0', schema: 6, at: iso(now) }, { setting: 'zone', value: 'UTC' }, { table: 'channel', row: { id: 1, name: 'climate', created: now } }, { table: 'field', row: { channel: 1, name: 'temp', created: now } }];
  for (let d = 1; d <= N; d++) l.push({ table: 'device', row: { id: d, identifier: 'd' + d, name: 'n' + d, guest: 0, created: now } });
  const at = []; for (let d = 1; d <= N; d++) for (let t = now - DAYS * DAY + Math.floor((d - 1) / N * STEP * MIN); t < now; t += STEP * MIN) at.push([t, d]); at.sort((a, b) => a[0] - b[0]);
  const parts = [l.map((x) => JSON.stringify(x)).join('\n') + '\n']; for (const [i, [t, d]] of at.entries()) parts.push(`{"table":"record","row":{"channel":1,"device":${d},"time":${t},"data":"{\\"temp\\":${20 + (i % 50) / 10},\\"humidity\\":${40 + (i % 20)}}"}}\n`); parts.push(JSON.stringify({ end: true, lines: l.length - 1 + at.length }) + '\n');
  const r = await hub.call('import', parts.join('')); if (r.status !== 200) throw new Error(JSON.stringify(r.data)); out.push(`${N} devices, each ${STEP} min, ${DAYS} days: ${at.length} records`);
  // Corrections. Large ones go on in parts: it is over when none of them is at work any more.
  const fix = async (body) => { const r = await hub.call('channels/climate/fix', body); if (r.status !== 200) throw new Error(JSON.stringify(r.data)); let f; await until(async () => { f = (await hub.get('channels/climate/fixes')).fixes; return f.every((x) => !x.atWork && !x.next); }, 60); return `records: ${f[0].n}`; }, last = async () => (await hub.get('channels/climate/fixes')).fixes[0].id;
  const mid = at[Math.floor(at.length / 2)]; await say('one value is written anew', () => fix({ time: mid[0], device: 'd' + mid[1], do: 'set', field: 'temp', value: 21.5 }));
  await say('one device, 7 days, 2 less', () => fix({ from: now - 7 * DAY, to: now, of: ['d2'], do: '-', field: 'temp', value: 2 })); await say('everything, 2 less', () => fix({ from: 0, to: now, do: '-', field: 'temp', value: 2 }));
  const id = await last(); await say('that is put back', async () => { const r = await hub.call('channels/climate/undo', { id }); let f; await until(async () => (f = (await hub.get('channels/climate/fixes')).fixes).every((x) => !x.atWork && !x.next), 60); return r.status; }); await say('the history is opened', async () => { await hub.get('channels/climate/fixes'); });
  // Tables
  const key = await hub.key(), table = (q) => async () => { const r = await (await fetch(`${key}/channels/climate/table?field=temp&across=device&${q}`)).json(); return `${r.rows.length} lines, ${r.columns.length} columns`; };
  await say('a table of 7 days by the hour', table('rows=hour&period=week')); await say('of 30 days by the day', table('rows=day&period=month')); if (DAYS > 100) await say('of 12 months by the day', table(`rows=day&hours=${365 * 24}`)); if (DAYS > 100) await say('of 12 months by the month', table('rows=month&period=year'));
  // What can be moved
  const d = (await post(hub.connect, { id: 'd1' })).data.url, controls = { settings: { light: { type: 'switch' } }, commands: { beep: {} } }; await say('the device says what can be moved', () => post(d, { controls }).then(() => undefined)); await say('it says the same again', () => post(d, { controls }).then(() => undefined));
  await hub.call('cards', { control: { to: 'd1', kind: 'settings', name: 'light' } }); const c = (await hub.get('cards')).cards[0]; await say('a switch on the dashboard is moved', () => hub.call(`cards/${c.id}/move`, { value: 'on' }).then(() => undefined)); await say('the cards are read again', () => hub.get('cards').then(() => undefined));
} catch (e) { out.push(String(e.stack)); process.exitCode = 1; } finally { console.log(out.join('\n')); stopAll(); setTimeout(() => process.exit(), 300); }
