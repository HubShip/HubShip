// Everything out into one file, a line of JSON for each thing, and back into an empty HubShip. URLs, keys, passkeys and secrets stay behind.
import { Bad } from './data.js';
import { inValue, outRow, schemaOf } from './shape.js';
import { show } from './time.js';
import { VERSION } from './version.js';
const TABLES = ['channel', 'field', 'device', 'tag', 'automation', 'destination', 'card', 'file', 'part', 'host', 'log', 'fix', 'was'], KEPT = ['zone', 'accept', 'autoChannel', 'urlDays', 'mail', 'inboxes', 'lang', 'everyone', 'look', 'icon', 'photo'], FORMAT = 3;
const line = (x) => JSON.stringify(x) + '\n';
const recordText = (time, data) => { const x = JSON.parse(data); if (!Number.isInteger(time) || x === null || typeof x !== 'object' || Array.isArray(x)) throw new Bad('a record cannot be read'); return JSON.stringify(x); };

export function exported(h) {
  const text = new TextEncoder();
  const all = (function* () {
    yield line({ hubship: FORMAT, version: VERSION, schema: schemaOf(h.sql), at: show(Date.now(), h.zone) });
    let n = 0;
    for (const k of KEPT) if (h.setting(k) !== undefined) { n++; yield line({ setting: k, value: h.setting(k) }); }
    for (const t of TABLES) for (const row of h.sql.exec(`SELECT * FROM ${t}${t === 'device' ? ' WHERE guest = 0' : ''}`)) { n++; yield line({ table: t, row: outRow(t === 'destination' ? h.outside.carried(row) : row) }); }
    for (const { id } of h.all('SELECT id FROM channel')) for (const { time, device, text } of h.data.records.all(id, null, -8.64e15)) { n++; yield line({ table: 'record', row: { channel: id, device, time, data: text } }); } // one by one: how they are kept is no matter of the file
    for (const s of h.sql.exec('SELECT s.device, s.settings, s.state, s.stateAt FROM session s JOIN device d ON d.id = s.device WHERE d.guest = 0')) { n++; yield line({ table: 'session', row: s }); }
    yield line({ end: true, lines: n });
  })();
  return new ReadableStream({ pull(c) { let out = ''; while (out.length < 256_000) { const r = all.next(); if (r.done) { if (out) c.enqueue(text.encode(out)); c.close(); return; } out += r.value; } c.enqueue(text.encode(out)); } });
}

export async function imported(h, body) {
  if (['device', 'channel', 'automation', 'pack', 'file'].some((t) => h.one(`SELECT 1 FROM ${t} LIMIT 1`))) throw new Bad('a backup goes into an empty HubShip only', 409);
  let head = null, end = null, n = 0, rest = '', batch = [];
  const columns = new Map(), fits = (t, row) => { if (!columns.has(t)) columns.set(t, new Set(t === 'record' ? ['channel', 'device', 'time', 'data'] : h.all(`SELECT name FROM pragma_table_info('${t}')`).map((c) => c.name))); return Object.keys(row).every((k) => columns.get(t).has(k)); };
  const put = () => { h.ctx.storage.transactionSync(() => { let list = [], of = null; const keep = () => { if (list.length) h.data.records.put(of, list); list = []; }; for (const l of batch) { if (l.table === 'record') { const { channel, device, time, data } = l.row; if (of !== channel) { keep(); of = channel; } list.push({ device, time, text: recordText(time, data) }); continue; } if (l.setting) { h.set(l.setting, l.value); continue; } const keys = Object.keys(l.row); h.run(`INSERT INTO ${l.table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`, ...keys.map((k) => inValue(l.row[k]))); } keep(); }); batch = []; };
  const take = (text) => {
    if (!text) return; let l; try { l = JSON.parse(text); } catch { throw new Bad('a line cannot be read'); }
    if (!head) { if (l.hubship !== FORMAT) throw new Bad('not a backup this version can read'); if (l.schema > schemaOf(h.sql)) throw new Bad('it was written by a newer version: update first', 409); head = l; return; }
    if (end) throw new Bad('something follows its end');
    if (l.end) { end = l; return; }
    if (!(l.setting ? KEPT.includes(l.setting) : [...TABLES, 'session', 'record'].includes(l.table) && l.row && typeof l.row === 'object' && fits(l.table, l.row))) throw new Bad('it holds something this version does not know');
    batch.push(l); n++; if (batch.length >= 1000) put();
  };
  try {
    for await (const part of body.pipeThrough(new TextDecoderStream())) { const l = (rest + part).split('\n'); rest = l.pop(); for (const x of l) take(x); }
    take(rest); put();
    if (!end || end.lines !== n) throw new Bad('it is cut short');
  } catch (e) { for (const t of [...TABLES, 'session', 'pack']) h.run(`DELETE FROM ${t}`); h.forget(); throw e.status ? e : new Bad(`the backup does not fit: ${e.message}`); }
  h.forget(); h.days.renew();
  for (const f of h.all('SELECT id FROM file WHERE report IS NULL')) await h.urls.make('f', { ref: f.id });
  for (const a of h.automations.all) if (a.def.when.on === 'webhook') await h.urls.make('w', { ref: a.id });
  h.run('UPDATE automation SET next = NULL'); h.forget(); h.arm(Date.now());
  return { ok: true, lines: n };
}
