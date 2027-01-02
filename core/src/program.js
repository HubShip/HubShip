// What a program of the owner's own asks with an API key: it reads, and if the key lets it, it moves devices.
import { mcp } from './agent.js';
import { Bad } from './data.js';
import * as clock from './time.js';
import { fits, OPS } from './rules.js';

/** The period and the conditions of a question: ?hours= or ?from=&to=, device=, tag=, where=temp>30 (more than one is fine). */
export function asked(h, params, now = Date.now(), ever = false) {
  const zone = h.zone, moment = (k) => { const v = params.get(k); if (v === null) return null; const t = clock.read(/^\d{9,}$/.test(v) ? Number(v) : v, zone); if (!t) throw new Bad(`${k}: not a time`); return t.ms; };
  let from, to = moment('to') ?? 8.64e15;
  if (params.has('hours')) { const n = Number(params.get('hours')); if (!(n > 0)) throw new Bad('hours: not a number'); from = now - n * 3_600_000; } else from = moment('from');
  if ((from === null || from === undefined) && ever) from = 0;
  if (from === null || from === undefined) throw new Bad('a period is needed: hours=24, or from= and to=');
  let devices = null;
  for (const d of params.getAll('device')) (devices ??= []).push(d === 'none' ? 0 : h.devices.number(d) ?? h.devices.get(d).id); // a device that was deleted is still to be found by its ID
  for (const t of params.getAll('tag')) { const l = h.devices.whom({ tag: t }); devices = devices ? devices.filter((d) => l.includes(d)) : l; }
  const where = params.getAll('where').map((w) => { const m = /^(.+?)\s*(>=|<=|!=|>|<|=)\s*(.*)$/.exec(w); if (!m || !OPS.includes(m[2])) throw new Bad('where: a field, a comparison and a value'); return { field: m[1], op: m[2], value: m[3] }; });
  const a = /^(\d+)\.(\d+)$/.exec(params.get('after') ?? '');
  return { from, to, devices, where, ...(a ? { after: { time: Number(a[1]), device: Number(a[2]) } } : {}) };
}
const view = ({ id, identifier, name, tags, settings, state, connected, model, version, seen, controls }, zone) => ({ id, identifier, name, tags, settings, state, controls, connected, model, version, seen: seen && clock.show(seen, zone) });

export async function program(h, key, request, url, [what, name, ...more], body) {
  const method = request.method, zone = h.zone, move = key.can === 'move' || key.can === 'ai-move';
  if (key.can.startsWith('ai') && method === 'POST' && (!what || what === 'mcp')) { const r = await mcp(h, key, body, { version: request.headers.get('MCP-Protocol-Version') }); return r.body === null ? new Response(null, { status: r.status }) : Response.json(r.body, { status: r.status }); }
  const r = ask(h, { method, what, name, more, params: url.searchParams, body, move, here: url, by: `api:${key.name}`, zone }); return r instanceof Response ? r : Response.json(r);
}
/** A table: ?rows=day&across=device&field=temp&how=avg, tag names in tags=, and the period: period=lastMonth, or hours=, from= and to=. */
function tableOf(h, channel, params) {
  const names = (k) => { const l = params.getAll(k).flatMap((x) => x.split(',')).map((x) => x.trim()).filter(Boolean); return l.length ? l : undefined; }, named = params.has('period');
  const def = { channel, rows: params.get('rows') ?? 'day', across: params.get('across') ?? 'device', fields: names('field'), how: names('how'), tags: names('tags'), ...(named ? { period: params.get('period') } : {}) };
  h.reports.check(def, named); const { devices, ...q } = asked(h, named ? new URLSearchParams([['hours', '1'], ...params].filter(([k]) => ['hours', 'device', 'tag'].includes(k))) : params), { columns, rows, all } = h.reports.make({ ...def, devices, ...(named ? {} : { from: q.from, to: q.to }) });
  return { columns: columns.map((c) => ('device' in c ? { device: c.device, name: h.devices.name(h.devices.number(c.device)), field: c.field, how: c.how } : c)), rows: rows.map(([time, ...values]) => ({ time, values })), all };
}
/** Logs: logs · logs/<category>?hours=&device=&where=result!=ok · logs/<category>/<id> · …/data?from=&to=&points=&field= · …/csv (all of it) */
function logsOf(h, category, [id, what, ...more], params, here) {
  if (!category) return { categories: h.logs.known() };
  if (more.length || (what && !['data', 'csv'].includes(what))) throw new Bad('not found', 404);
  if (!id) { const n = params.get('before'), r = h.logs.found(category, { ...asked(h, params, undefined, true), before: n === null ? null : Number(n) || 0 }); let next = null; if (r.before !== null) { const u = new URL(here); u.searchParams.set('before', r.before); next = u.href; } return { logs: r.logs, next }; }
  if (!what) return h.logs.one(category, id); if (what === 'csv') return h.logs.csv(category, id);
  const number = (k) => { if (!params.has(k)) return undefined; const v = Number(params.get(k)); if (params.get(k).trim() === '' || !Number.isFinite(v)) throw new Bad(`${k}: an index is a number`); return v; }, points = number('points'), names = params.getAll('field');
  if (points !== undefined && !(Number.isInteger(points) && points > 0 && points <= 10_000)) throw new Bad('points: 1 to 10000. All of it, however long it is: csv in place of data'); // the answer is put together in memory
  return h.logs.part(category, id, { from: number('from'), to: number('to'), points, names: names.length ? names : undefined });
}
/** The same questions for a program and for an AI. */
export function ask(h, { method, what, name, more = [], params, body, move, here, by, zone }) {
  if (method === 'GET' && what === 'channels' && more.length === 1 && more[0] === 'table') return tableOf(h, name, params);
  if (method === 'GET' && what === 'logs') return logsOf(h, name, more, params, here);
  if (more.length) throw new Bad('not found', 404);
  if (method === 'GET') {
    if (what === 'devices') return name ? view(h.devices.brief(h.devices.get(name)), zone) : { devices: h.devices.list().map((d) => view(d, zone)) };
    if (what === 'channels' && !name) return { channels: h.data.list().map((c) => ({ name: c.name, fields: c.fields.filter((f) => !f.hidden).map((f) => f.name), last: c.last && clock.show(c.last, zone) })) };
    if (what === 'channels') {
      const c = h.data.channel(name), { records, after } = h.data.page(c, asked(h, params));
      let next = null;
      if (after) { const u = new URL(here); if (u.searchParams.has('hours')) { u.searchParams.set('from', String(Date.now() - u.searchParams.get('hours') * 3_600_000)); u.searchParams.delete('hours'); } u.searchParams.set('after', `${after.time}.${after.device}`); next = u.href; }
      return { records: records.map((r) => ({ time: clock.show(r.time, zone), device: h.devices.id(r.device), data: r.data })), next };
    }
    if (what === 'commands' && name) return h.devices.commandView(name);
  }
  if (method === 'POST' && (what === 'settings' || what === 'commands') && !name) {
    if (!move) throw new Bad('this API key can only look', 403);
    const list = h.devices.whom(body?.to);
    if (what === 'settings') return { ok: true, devices: list.length, changed: h.devices.set(list, body.set, { by, machine: true }) };
    const ids = h.devices.command(list, body, { by, machine: true }); return { id: ids[0] ?? null, ids };
  }
  throw new Bad('not found', 404);
}
