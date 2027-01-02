// What the console asks. Administrators may do everything. The others see the dashboard and nothing else; operators also move what
// is on it, and say that they look after an alert.
import { asks } from './agent.js';
import { exported, imported } from './backup.js';
import { Bad } from './data.js';
import { fetchNews } from './latest.js';
import { asked } from './program.js';
import { zoneOk, dayStart, read, show } from './time.js';
import { VERSION } from './version.js';

const ok = (x = {}) => Response.json({ ok: true, ...x });
const download = (body, type, name) => new Response(body, { headers: { 'Content-Type': type, 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}` } });

export async function consoleApi(h, request, url, path) {
  const method = request.method, origin = request.headers.get('Origin'), [a, b, c] = path, all = path.join('/'), q = url.searchParams;
  const no = (status = 404, why = 'not found') => { throw new Bad(why, status); };
  const live = request.headers.get('Upgrade') === 'websocket';
  if ((method !== 'GET' || live) && origin !== url.origin) no(403, 'from another site'); // another page must not act through somebody's browser
  const who = await h.people.who(request), where = { origin: url.origin, host: url.hostname };
  const body = method === 'POST' && !['import', 'files'].includes(a) ? await request.json().catch(() => no(400, 'not JSON')) : null;

  if (method === 'GET' && all === 'state') {
    const m = await h.made(); let first = false;
    if (!m.shown) { first = true; h.set('made', { ...m, shown: true }); } // opened for the first time: from now on CONSOLE_PATH alone does not lead here
    if (h.setting('origin') !== url.origin) h.set('origin', url.origin);
    const base = { version: VERSION, open: h.people.open(), first, look: h.look };
    return Response.json(who ? { ...base, in: true, me: { name: who.name, role: who.role }, zone: h.zone, zoneSet: h.setting('zone') !== undefined, now: Date.now(), good: h.days.good(who) } : base);
  }
  if (method === 'POST') { const w = await h.people.way(all, body, who, where); if (w) return Response.json(w.body, { headers: w.cookie ? { 'Set-Cookie': w.cookie } : {} }); }
  if (!who) no(401, 'not let in');
  const by = who.name ?? 'console';

  // ---- for everybody ----
  if (live && all === 'live') return h.screen(who);
  if (method === 'GET' && all === 'cards') { const cards = h.days.shown(); return Response.json({ cards, names: h.days.names(cards) }); }
  if (all === 'days') return h.days.answer(who, body); // what this browser has not got yet
  if (method === 'GET' && all === 'push') return Response.json({ key: (await h.outside.key()).publicKey }); // everybody may have this browser of theirs told
  if (all === 'notify/subscribe') { h.outside.subscribe(body, who.id); return ok(); }
  if (all === 'notify/unsubscribe') { h.run('DELETE FROM subscription WHERE endpoint = ? AND person IS ?', String(body.endpoint), who.id); return ok(); }
  if (method === 'POST' && a === 'cards' && ['move', 'take'].includes(c)) { // what is on the dashboard may be moved there, by who may move
    if (who.role === 'viewer') no(403, 'you can look at the dashboard'); const card = h.days.cards().find((x) => x.id === Number(b)) ?? no();
    if (c === 'move') return card.control ? ok(h.controls.move(card, body, by)) : no(); if (!card.alerts || (card.alerts.of?.length && !card.alerts.of.includes(Number(body.id)))) no();
    h.automations.take(body.id, body.key, Boolean(body.on), who.name); return ok();
  }
  if (who.role !== 'admin') no(403, 'you can look at the dashboard');

  // ---- data ----
  if (method === 'GET') {
    if (all === 'channels') return Response.json({ channels: h.data.list(), auto: h.setting('autoChannel', true) });
    if (a === 'channels' && c === 'csv') return download(h.data.csv(h.data.channel(b), asked(h, q)), 'text/csv; charset=utf-8', `${b}.csv`);
    if (a === 'channels' && c === 'fixes') return Response.json(h.fixes.list(b, q.has('before') ? Number(q.get('before')) : undefined));
    if (a === 'channels' && c === 'used') return Response.json({ used: h.automations.uses(b) });
    if (all === 'logs') return Response.json({ categories: h.logs.categories() }); if (a === 'logs' && b && !c) return Response.json({ logs: h.logs.list(b) });
    if (a === 'log' && b && !c) return Response.json(h.logs.get(b)); if (a === 'log' && c === 'data') return h.logs.data(b, Number(q.get('from')) || 0, q.has('to') ? Number(q.get('to')) : undefined);
    if (all === 'devices') return Response.json({ devices: h.devices.list(), accept: h.setting('accept', true) });
    if (a === 'devices' && b && !c) return Response.json(h.devices.full(h.devices.get(b)));
    if (all === 'connections') return Response.json({ shared: h.urls.list('s'), connect: h.urls.list('c'), accept: h.setting('accept', true), days: h.setting('urlDays', 7) });
    if (all === 'automations') return Response.json({ automations: h.automations.list() });
    if (a === 'automations' && c === 'runs') return Response.json({ runs: h.automations.runs(h.automations.get(b).id) });
    if (all === 'destinations') return Response.json({ destinations: h.outside.destinations(), mail: h.setting('mail') ?? null, people: h.people.open() ? [] : h.people.list().map(({ id, name }) => ({ id, name })) });
    if (all === 'home') { const cards = q.has('first') ? h.days.shown() : null; return Response.json({ ...home(h), ...(cards ? { cards, names: h.days.names(cards), channels: h.data.list(), list: h.devices.list() } : {}) }); } // first: all that the page begins with, in one answer
    if (all === 'notices') return Response.json({ notices: h.outside.notices(), asks: asks.list(h), browsers: h.one('SELECT count(*) AS n FROM subscription').n });
    if (all === 'inboxes') return Response.json({ mail: h.setting('mail') ?? null, inboxes: h.automations.inboxes() });
    if (all === 'settings') return Response.json({ zone: h.zone, size: h.sql.databaseSize, mail: h.setting('mail') ?? null, keys: h.urls.list('a'), secrets: h.all('SELECT name, created FROM secret ORDER BY name'), hosts: h.all('SELECT host FROM host ORDER BY host').map((x) => x.host), people: h.people.open() ? [] : h.people.list(), passkeys: h.people.mine(who), open: h.people.open(), log: h.all('SELECT * FROM log ORDER BY id DESC LIMIT 100').map((x) => ({ ...x, detail: JSON.parse(x.detail) })) });
    if (all === 'updates') return Response.json({ version: VERSION, ...(await fetchNews(h.env, VERSION)) });
    if (all === 'files') return Response.json({ files: h.files.list() });
    if (all === 'reports') return Response.json({ reports: h.files.reports() });
    if (a === 'files' && b && !c) return h.files.serve(Number(b), true);
    if (all === 'export') { h.log(by, 'export', {}); return download(exported(h), 'application/x-ndjson; charset=utf-8', `hubship-${show(Date.now(), h.zone).slice(0, 10)}.ndjson`); }
    no();
  }
  if (method !== 'POST') no(405, 'not that way');
  switch (a) {
    case 'channels':
      if (!b) { h.data.make(body.name); return ok(); }
      if (c === 'fix') return ok(h.fixes.make(b, body, who.name)); if (c === 'undo') return ok(h.fixes.undo(b, body.id, who.name));
      if (c === 'remove') h.data.remove(b); else if (!c) h.data.change(b, body); else no();
      return ok();
    case 'log': if (c === 'remove') { const { category, title } = h.logs.get(b); h.logs.remove(b); h.log(by, 'log removed', { category, log: b, title }); } else if (b && !c) h.logs.change(b, body); else no(); return ok();
    case 'devices': {
      if (!b) return Response.json(h.devices.add(body, by));
      const d = h.devices.get(b);
      if (!c) h.devices.change(d, body, by);
      else if (c === 'settings') return ok({ changed: h.devices.set([d.id], body.set, { by }) });
      else if (c === 'commands') return ok({ ids: h.devices.command([d.id], body, { by }) });
      else if (c === 'revoke') { h.devices.revoke(d.id); h.log(by, 'revoke', { device: b }); } else if (c === 'reset') return Response.json(h.devices.reset(d, by));
      else if (c === 'remove') h.devices.remove(d, by); else no();
      return ok();
    }
    case 'settings': { const l = h.devices.whom(body.to); return ok({ devices: l.length, changed: h.devices.set(l, body.set, { by }) }); }
    case 'commands': { const l = h.devices.whom(body.to); return ok({ devices: l.length, ids: h.devices.command(l, body, { by }) }); }
    case 'program': {
      const l = h.devices.whom(body.to); if (body.version !== null && (!body.version || !body.url)) no(400, 'a program has a version and a URL');
      h.devices.program(l, body.version === null ? null : { version: String(body.version), url: String(body.url) }, by); return ok({ devices: l.length });
    }
    case 'options': {
      if (body.zone !== undefined) { if (!zoneOk(body.zone)) no(400, 'not a time zone'); h.set('zone', body.zone); h.run('UPDATE automation SET next = NULL'); h.automations.forget(); h.days.rezoned(); h.arm(Date.now()); }
      for (const k of ['accept', 'autoChannel']) if (typeof body[k] === 'boolean') h.set(k, body[k]);
      if (body.urlDays !== undefined) { if (!(body.urlDays > 0)) no(400, 'not a number of days'); h.set('urlDays', Number(body.urlDays)); }
      if (body.mail !== undefined) { const m = String(body.mail ?? '').trim().toLowerCase(); if (m && !/^[^\s@+]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(m)) no(400, 'an address like hubship@example.com'); h.set('mail', m || null); }
      h.log(by, 'options', body); return ok();
    }
    case 'look': h.dress(body); h.log(by, 'look', Object.fromEntries(Object.entries(body).map(([k, v]) => [k, ['icon', 'photo'].includes(k) ? Boolean(v) : v]))); return ok({ look: h.look });
    case 'connections': {
      const kind = body.kind === 'shared' ? 's' : 'c';
      if (b === 'remove') h.urls.remove(kind, body.id); else await h.urls.make(kind, { name: body.name || null });
      h.log(by, b === 'remove' ? 'URL removed' : 'URL added', { kind: body.kind, name: body.name }); return ok();
    }
    case 'automations':
      if (!b) return Response.json(await h.automations.save(null, body, by));
      if (c === 'remove') h.automations.remove(b, by); else if (c === 'on') h.automations.active(b, body.on, by); else if (c === 'run') return Response.json({ run: h.automations.now(b) }); else if (c === 'take') h.automations.take(b, body.key, Boolean(body.on), who.name); else if (!c) await h.automations.save(Number(b), body, by); else no();
      return ok();
    case 'destinations': {
      if (['ja', 'en'].includes(body.lang)) h.set('lang', body.lang); // for what goes out in words of HubShip itself
      if (c === 'test') return ok({ sent: await h.outside.test(Number(b)) });
      if (c === 'remove') h.outside.removeDestination(Number(b)); else if (c) no(); else return ok(await h.outside.keepDestination(b === undefined ? null : Number(b), body));
      return ok();
    }
    case 'asks': await asks.answer(h, b, Boolean(body.yes), who); return ok();
    case 'cards':
      if (b && c === 'remove') h.run('DELETE FROM card WHERE id = ?', Number(b));
      else if (body.control || body.alerts) { const def = JSON.stringify({ title: body.title || null, ...(body.control ? { control: h.controls.check(body.control) } : { alerts: body.alerts.of?.length ? { of: body.alerts.of.map(Number) } : {} }) }); if (b) h.run('UPDATE card SET def = ? WHERE id = ?', def, Number(b)); else h.run('INSERT INTO card (def) VALUES (?)', def); }
      else { if (!body.channel) no(400, 'choose a channel'); const { table: x } = body, period = body.period ?? 'today'; if (x) h.reports.check({ ...x, channel: body.channel, fields: body.fields, period }); const def = JSON.stringify({ title: body.title || null, channel: body.channel, fields: body.fields, devices: body.devices, tags: body.tags, period, ...(x ? { table: { rows: x.rows, across: x.across, how: x.how ?? ['avg'], ...(x.tags?.length ? { tags: x.tags } : {}) } } : {}) }); if (b) h.run('UPDATE card SET def = ? WHERE id = ?', def, Number(b)); else h.run('INSERT INTO card (def) VALUES (?)', def); }
      h.days.changed(); return ok();
    case 'keys': {
      if (b === 'remove') { h.urls.remove('a', body.id); h.log(by, 'API key removed', {}); return ok(); }
      if (!['look', 'move', 'ai-look', 'ai-move'].includes(body.can) || !body.name) no(400, 'an API key has a name, and what it can do');
      h.log(by, 'API key made', { name: body.name, can: body.can }); return ok({ url: (await h.urls.make('a', { name: String(body.name), can: body.can })).url });
    }
    case 'inboxes': { if (b === 'remove') h.automations.dropInbox(body.to); const to = b === 'remove' ? body.to : h.automations.inbox(body.to); h.log(by, b === 'remove' ? 'mail address removed' : 'mail address added', { to }); return ok({ to }); }
    case 'secrets': if (b === 'remove') h.run('DELETE FROM secret WHERE name = ?', String(body.name)); else await h.outside.keep(body.name, body.value); h.log(by, b === 'remove' ? 'secret removed' : 'secret kept', { name: body.name }); return ok();
    case 'hosts': if (b === 'remove') h.run('DELETE FROM host WHERE host = ?', String(body.host)); else h.outside.allow(body.host); h.log(by, b === 'remove' ? 'host removed' : 'host allowed', { host: body.host }); return ok();
    case 'files': if (b && c === 'remove') { h.files.remove(Number(b)); return ok(); } return ok(await h.files.add(q.get('name'), request.headers.get('Content-Type'), await request.arrayBuffer()));
    case 'people': return Response.json(await h.people.manage(all, body, who));
    case 'passkey': if (b === 'remove') { h.people.removeKey(body.id, who); return ok(); } break;
    case 'door': return ok({ url: await h.newDoor(by) });
    case 'import': return Response.json(await imported(h, request.body));
    case 'back': { const m = read(body.at, h.zone) ?? no(400, 'not a time'); h.log(by, 'back', { at: body.at }); return Response.json(await h.back(m.ms)); }
  }
  return no();
}

/** What the first page shows: what was heard last, of each device in each channel, and what is going on. */
function home(h) {
  const now = Date.now(), DAY = 86_400_000, made = new Set(h.automations.list().flatMap((a) => [...a.then, ...(a.back ?? [])].filter((x) => x.do === 'sum').map((x) => x.into))), values = []; // a summary is not what is measured now
  for (const c of h.data.channels.values()) {
    if (c.name.startsWith('_') || made.has(c.name)) continue;
    const fields = [...h.data.fields(c).values()];
    for (const { time, device, text } of h.data.latest(c.id, now - DAY)) values.push({ channel: c.name, device: h.devices.id(device), name: h.devices.name(device), time, data: JSON.parse(text), fields });
  }
  const devices = h.devices.list().filter((d) => !d.guest), today = dayStart(now, h.zone);
  return { apart: [...made], values: values.sort((a, b) => String(a.name ?? '').localeCompare(String(b.name ?? '')) || a.channel.localeCompare(b.channel)), devices: { all: devices.length, heard: devices.filter((d) => d.connected || d.seen > now - DAY).length }, going: h.automations.list().filter((a) => a.going?.length).map(({ id, name, going }) => ({ id, name, going })), notices: h.outside.notices(5), today: h.one('SELECT count(*) AS n FROM notice WHERE at >= ?', today).n, connect: h.urls.list('s')[0]?.url ?? null };
}
