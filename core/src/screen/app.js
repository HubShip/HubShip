// The console. It runs in the browser, as plain script: one page, a part for each word in the menu. What it can do is what
// console.js lets it do.
export function app(WORDS, graph, CHARS, store, fits) {
  const lang = (navigator.language || 'en').startsWith('ja') ? 'ja' : 'en', t = WORDS[lang], root = document.getElementById('app');
  document.documentElement.lang = lang;
  const invite = /^#invite=([\w-]+)/.exec(location.hash)?.[1];
  let me = null, zone = 'UTC', line = null, hears = [], wakes = [];

  // ---- small parts ----
  function el(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props ?? {})) if (k.startsWith('aria')) e.setAttribute('aria-' + k.slice(4).toLowerCase(), v); else if (v !== undefined) e[k] = v;
    e.append(...kids.flat(5).filter((x) => x !== null && x !== undefined && x !== false && x !== '')); return e;
  }
  const pic = (id, box = '0 0 64 64') => { const NS = 'http://www.w3.org/2000/svg', e = document.createElementNS(NS, 'svg'), u = document.createElementNS(NS, 'use'); e.setAttribute('viewBox', box); e.setAttribute('aria-hidden', 'true'); u.setAttribute('href', '#' + id); e.append(u); return e; };
  /** The round letters are those of CHARS only. A name with another one is written in the letters of this browser, all of it. */
  const round = new Set(CHARS), own = (text) => ([...String(text)].every((c) => c <= '~' || round.has(c)) ? '' : 'own');
  const ICONS = { dashboard: 'i-screen', data: 'i-chart', connections: 'i-antenna', devices: 'i-board', automations: 'i-auto', notifications: 'i-bell', settings: 'i-sliders' };
  const head = (part, title, more, before) => el('div', { className: 'head' }, pic(ICONS[part]), el('div', null, more === undefined && link(part, t[part]), el('h1', { className: own(title) }, before, title), more && el('p', { textContent: more })));
  const note = (text, cls = 'note') => el('p', { className: cls, textContent: text }), h2 = (text) => el('h2', { textContent: text, className: own(text) }), chip = (text) => el('span', { className: 'chip', textContent: text });
  const when = (ms) => (ms ? new Date(ms).toLocaleString(lang, { timeZone: zone, month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : t.never);
  const text = (v) => (v === undefined || v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : typeof v === 'number' ? String(Number(v.toPrecision(8))) : String(v));
  /** 10 is a number, on is a text, true is yes. */
  const typed = (v) => { const s = v.trim(); try { return JSON.parse(s); } catch { return s; } };
  let saying = 0; const said = document.body.appendChild(el('div', { id: 'said', role: 'status' }));
  const say = (words, cls = 'good') => { said.replaceChildren(note(words, cls)); clearTimeout(saying); saying = setTimeout(() => said.replaceChildren(), 5000); };
  const asking = new Map(); // parts of one page that want the same get one answer
  async function call(path, body, raw) {
    let r; try { r = await fetch('api/' + path, body === undefined ? {} : { method: 'POST', body: raw ? body : JSON.stringify(body) }); } catch { throw new Error(t.offline); }
    if (r.ok) return r; if (r.status === 401 && me) { me = null; begin(); } throw new Error((await r.json().catch(() => ({}))).error ?? String(r.status));
  }
  async function ask(path, body, raw) {
    if (body !== undefined) { asking.clear(); try { return await (await call(path, body, raw)).json(); } finally { asking.clear(); } }
    if (!asking.has(path)) { const x = call(path).then((r) => r.json()); asking.set(path, x); const gone = () => setTimeout(() => asking.get(path) === x && asking.delete(path), 500); x.then(gone, gone); } return asking.get(path);
  }
  const kept = store(fits, (body) => call('days', body)); // what this browser holds
  /** A button that does something: it waits, says how it went, and shows the page anew. */
  const button = (words, go, { cls = '', sure, after = draw, done = t.done } = {}) => { const b = el('button', { type: 'button', className: cls, textContent: words }); b.onclick = async () => { if (sure && !confirm(sure)) return; b.disabled = true; try { const r = await go(); if (r !== false) { if (done) say(typeof r === 'string' ? r : done); await after?.(); } } catch (e) { say(t.failed + e.message, 'bad'); } b.disabled = false; }; return b; };
  const small = (words, go, o = {}) => button(words, go, { ...o, cls: 'small ' + (o.cls ?? '') }), del = (go, o = {}) => small(t.remove, go, { sure: t.sure, ...o });
  const field = (words, input) => el('label', { className: 'field' }, words, input), input = (o = {}) => el('input', { type: 'text', autocomplete: 'off', spellcheck: false, autocapitalize: 'off', ...o });
  const choose = (list, value, onchange) => { const s = el('select', null, list.map(([v, words]) => el('option', { value: v, textContent: words, selected: v === value }))); if (onchange) s.onchange = () => onchange(s.value); return s; };
  const tick = (words, checked, onchange) => { const i = el('input', { type: 'checkbox', checked }); if (onchange) i.onchange = () => onchange(i.checked, i); return Object.assign(el('label', { className: 'tick' + (onchange ? ' switch' : '') }, i, words), { box: i }); };
  const row = (...x) => el('div', { className: 'row' }, x), part = (title, ...x) => el('section', null, title && h2(title), x), fold = (title, ...x) => el('details', null, el('summary', { textContent: title }), x);
  const table = (head, rows) => el('div', { className: 'scroll' }, el('table', null, head && el('thead', null, el('tr', null, head.map((h) => el('th', { textContent: h })))), el('tbody', null, rows.map((r) => el('tr', null, r.map((c) => (c instanceof HTMLTableCellElement ? c : el('td', null, c))))))));
  const copyable = (words) => row(el('pre', { textContent: words }), small(t.copy, async () => { await navigator.clipboard.writeText(words); }, { after: null, done: t.copied }));
  const link = (to, words) => el('a', { href: '#/' + to, textContent: words }), full = (token) => location.origin + '/' + token;
  const at = (ms) => el('time', { dateTime: new Date(ms || 0).toISOString(), textContent: when(ms) });
  /** Hears what changes, and answers at most once in so many seconds; less often when that takes long, and not before somebody looks. */
  const live = (fits, go, seconds = 1) => {
    let wait = null, last = 0, took = 0, due = false;
    const run = () => { if (wait) return; if (document.hidden) { due = true; return; } wait = setTimeout(async () => { wait = null; due = false; const from = performance.now(); last = Date.now(); try { await go(); } catch { /* the next one */ } took = performance.now() - from; }, Math.max(150, last + Math.max(seconds * 1000, took * 10) - Date.now())); };
    hears.push((m) => { if (m.back || fits(m)) run(); }); wakes.push(() => { if (due) run(); });
  };
  /** A part of the page that is made anew by itself. */
  const fresh = async (make, fits, seconds) => { const box = el('div'), go = async (x) => { box.replaceChildren(...[await make(x)].flat(3).filter(Boolean)); }; await go(); if (fits) live(fits, () => go(), seconds); return Object.assign(box, { go }); };

  // ---- the line on which changes arrive ----
  let opened = null, lost = false, beat = () => {};
  /** Resolves when the line is there, or cannot be had: from then on nothing is missed. */
  function listen() {
    if (line) return opened; const ws = line = new WebSocket(location.href.split('#')[0].replace(/^http/, 'ws') + 'api/live'); let ping, quiet = false;
    beat = () => { if (ws.readyState !== 1) return; if (quiet) return ws.close(); quiet = true; ws.send('ping'); }; // no answer to the last one: it only looks as if it were there
    return opened = new Promise((ready) => {
      ws.onopen = () => { ping = setInterval(beat, 30_000); };
      ws.onmessage = (e) => { quiet = false; if (e.data === 'pong') return; asking.clear(); const m = JSON.parse(e.data); if (m.at !== undefined) kept.hear(m); if (m.at !== undefined && !m.records) { ready(); if (!lost) return; lost = false; m.back = true; } for (const h of hears) h(m); };
      ws.onclose = (e) => { clearInterval(ping); ready(); if (line !== ws) return; line = null; lost = e.code !== 4003; kept.deaf(); if (!lost) return begin(); setTimeout(() => me && !document.hidden && listen(), 5000); };
    });
  }
  const hangUp = () => { const ws = line; line = null; lost = false; kept.deaf(); ws?.close(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) return kept.flush(); if (!me) return; if (line) beat(); else listen(); for (const w of wakes) w(); });
  setInterval(() => kept.flush(), 300_000);

  // ---- whom something is for ----
  const whom = (devices, value, { it, all = true } = {}) => {
    const tags = [...new Set(devices.flatMap((d) => d.tags))].sort(), now = value && typeof value === 'object' ? 'tag:' + value.tag : value;
    const s = choose([...(it ? [['it', t.theDevice]] : []), ...(all ? [['all', t.all]] : []), ...tags.map((x) => ['tag:' + x, t.tag + ': ' + x]), ...devices.filter((d) => !d.guest).map((d) => [d.id, d.name || d.identifier || d.id])], now);
    return Object.assign(s, { to: () => (s.value.startsWith('tag:') ? { tag: s.value.slice(4) } : s.value) });
  };
  /** Rows of names and values that can be added to. */
  const pairs = (have = {}, names = [], words = [t.item, t.value], extra) => {
    const box = el('div'), list = 'n' + Math.random().toString(36).slice(2), add = (k = '', v) => {
      const key = input({ value: k }), val = input({ value: v === undefined || (v && v.opposite) ? '' : typeof v === 'string' && typed(v) !== v ? JSON.stringify(v) : text(v) }); key.setAttribute('list', list);
      const turn = extra && tick(t.opposite, Boolean(v && v.opposite), (on) => { val.disabled = on; }); if (turn && turn.box.checked) val.disabled = true;
      const r = row(field(words[0], key), field(words[1], val), turn, small('×', () => { r.remove(); }, { after: null, done: '' })); r.read = () => (key.value.trim() ? [key.value.trim(), turn?.box.checked ? { opposite: true } : typed(val.value)] : null); box.append(r);
    };
    for (const [k, v] of Object.entries(have)) add(k, v); if (!Object.keys(have).length) add();
    return Object.assign(el('div', null, el('datalist', { id: list }, names.map((n) => el('option', { value: n }))), box, small(t.addItem, () => add(), { after: null, done: '' })), { read: () => Object.fromEntries([...box.children].map((r) => r.read()).filter(Boolean)) });
  };
  const OPS = [['>', '>'], ['>=', '≥'], ['<', '<'], ['<=', '≤'], ['=', '='], ['!=', '≠'], ['has', t.has]];
  const conditions = (have = [], fields = []) => {
    const box = el('div'), list = 'c' + Math.random().toString(36).slice(2), add = (c = {}) => { const f = input({ value: c.field ?? '' }), o = choose(OPS, c.op ?? '>'), v = input({ value: text(c.value) }); f.setAttribute('list', list); const r = row(field(t.field, f), field('\u00a0', o), field(t.value, v), small('×', () => { r.remove(); box.dispatchEvent(new Event('change')); }, { after: null, done: '' })); r.read = () => (f.value.trim() && v.value.trim() ? { field: f.value.trim(), op: o.value, value: typed(v.value) } : null); box.append(r); };
    for (const c of have) add(c);
    return Object.assign(el('div', null, el('datalist', { id: list }, fields.map((n) => el('option', { value: n }))), box, small(t.addCondition, () => add(), { after: null, done: '' })), { read: () => [...box.children].map((r) => r.read()).filter(Boolean) });
  };
  const PERIODS = ['hour', 'today', 'yesterday', 'week', 'month'];
  const label = (d) => (d ? kept.names[d] || d : '–');
  /** One graph for each field. named: the fields, with their names and units. */
  const graphs = (g, named, half) => {
    const known = [...named.keys()], fields = [...new Set(g.lines.map((l) => l.field))].sort((a, b) => (known.indexOf(a) + 1 || 1e6) - (known.indexOf(b) + 1 || 1e6));
    return fields.map((f) => graph({ el, t, lang, zone, when }, { lines: g.lines.filter((l) => l.field === f), from: g.from, to: Math.min(g.to, Math.max(...g.lines.flatMap((l) => l.points.map((p) => p[0])), g.from + 3600_000)), name: named.get(f)?.label || f, unit: named.get(f)?.unit, half, label }));
  };
  /** The channels that are there: what is held of others goes. */
  let swept = false; const sweep = (ids) => { if (swept) return; swept = true; kept.prune((_, base) => ids.has(base.split('|')[0])); };

  // ---- data ----
  async function data(name, ...more) {
    if (name) return channel(decodeURIComponent(name), ...more);
    let { channels, auto } = await ask('channels'); const conn = channels.length ? null : await ask('connections'), box = el('div'); sweep(new Set(channels.map((c) => String(c.id))));
    const paint = () => box.replaceChildren(channels.length ? part(null, table([t.channel, t.fields, t.last], channels.map((c) => [link('data/' + encodeURIComponent(c.name), c.name), c.fields.filter((f) => !f.hidden).map((f) => f.label || f.name).join(', '), at(c.last)]))) : part(null, note(t.noChannels), conn?.shared[0] && [note(t.sendOnce), copyable(`curl -H 'Content-Type: application/json' -d '{"temp": 23.5, "humidity": 41}' '${full(conn.shared[0].url)}/climate'`)])); paint();
    hears.push((m) => { for (const r of m.records ?? []) { const c = channels.find((x) => x.name === r.channel); if (c && r.time > (c.last ?? 0)) c.last = r.time; } }); live((m) => m.records, paint, 5); live((m) => m.channels, async () => { ({ channels } = await ask('channels')); paint(); }, 1);
    return [box, part(null, tick(t.autoChannel, auto, (on) => ask('options', { autoChannel: on }).then(() => say(t.saved), (e) => say(t.failed + e.message, 'bad'))), fold(t.add, (() => { const n = input(); return row(field(t.channel, n), button(t.add, () => ask('channels', { name: n.value.trim() }))); })()))];
  }
  async function channel(name) {
    const [{ channels }, { devices }] = await Promise.all([ask('channels'), ask('devices')]), c = channels.find((x) => x.name === name); if (!c) return part(name, note(t.none));
    for (const d of devices) kept.names[d.id] = d.name || d.identifier || d.id;
    const path = 'channels/' + encodeURIComponent(name) + '/', hidden = c.fields.filter((f) => f.hidden).map((f) => f.name), fields = c.fields.filter((f) => !f.hidden).map((f) => f.name), named = new Map(c.fields.map((f) => [f.name, f]));
    let period = 'today', from = '', to = '', many = 100, where = [], round = 0;
    const who = whom(devices, 'all'), cond = conditions([], fields), view = el('div'), list = el('div'), chips = el('div', { className: 'chips' }), span = el('div', { hidden: true });
    const want = () => { const w = who.to(); return kept.want({ id: c.id, channel: name, of: w === 'all' ? null : w.tag ? devices.filter((d) => d.tags.includes(w.tag)).map((d) => d.id) : [w], where, not: hidden }, period, from, to); };
    const short = (ms) => { const d = new Date(ms); return d.toLocaleDateString('sv', { timeZone: zone }).slice(5) + ' ' + d.toLocaleTimeString('sv', { timeZone: zone }) + '.' + String(ms % 1000).padStart(3, '0'); };
    const paint = async () => {
      const mine = ++round, w = want(); if (!kept.current(w)) await kept.need([w]); if (mine !== round) return; const g = kept.series(w); view.replaceChildren(...(g.count ? [el('p', { className: 'soft', textContent: t.count(g.count.toLocaleString(lang)) }), ...graphs(g, named)] : [note(t.noRecords)]));
      const { records, more } = await kept.newest(w, many); if (mine !== round) return; const keys = [...new Set([...fields, ...records.flatMap((r) => Object.keys(r[2]))])].filter((k) => !hidden.includes(k));
      list.replaceChildren(...(records.length ? [table([t.time, t.device, ...keys.map((k) => named.get(k)?.label || k)], records.map((r) => [short(r[0]), r[1] ? link('devices/' + r[1], label(r[1])) : '–', ...keys.map((k) => text(r[2][k]))]))] : []), ...(more ? [button(t.more, async () => { many += 100; await paint(); }, { after: null, done: '' })] : []));
    };
    const show = () => { many = 100; where = cond.read(); return paint(); }, go = () => show().catch((e) => say(t.failed + e.message, 'bad'));
    const pick = (p) => { period = p; for (const b of chips.children) b.ariaPressed = String(b.value === p); span.hidden = p !== 'range'; if (p !== 'range') go(); };
    for (const p of [...PERIODS, 'range']) { const b = el('button', { type: 'button', className: 'chip', value: p, textContent: t[p] }); b.onclick = () => pick(p); b.ariaPressed = String(p === period); chips.append(b); }
    const f = input({ type: 'datetime-local' }), u = input({ type: 'datetime-local' }), q = () => { const w = want(), p = new URLSearchParams({ from: w.from, to: w.to }), x = who.to(); if (x !== 'all') p.set(x.tag ? 'tag' : 'device', x.tag ?? x); for (const y of cond.read()) p.append('where', `${y.field}${y.op}${y.value}`); return p; }; span.append(row(field(t.from, f), field(t.to, u)));
    who.onchange = go; await show(); live((m) => [...(m.records ?? []), ...(m.again ?? [])].some((r) => r.channel === name), paint, 2);
    const names = c.fields.map((x) => ({ x, label: input({ value: x.label ?? '' }), unit: input({ value: x.unit ?? '' }), shown: tick('', !x.hidden) })); for (const n of names) n.shown.box.ariaLabel = `${t.isShown}: ${n.x.name}`;
    return [head('data', name), part(null, chips, span, row(field(t.device, who)), cond, row(button(t.show, async () => { from = f.value; to = u.value; await show(); }, { cls: 'main', after: null, done: '' }), button(t.csv, () => { from = f.value; to = u.value; open('api/' + path + 'csv?' + q(), '_self'); }, { after: null, done: '' }))), part(null, view, hidden.length > 0 && note(t.hiddenNow(hidden.join(', ')))), part(t.records, list),
      part(null, fold(t.fieldNames, table([t.field, t.shownAs, t.unit, t.isShown], names.map((n) => [n.x.name, n.label, n.unit, n.shown])), note(t.hideNote), row(button(t.save, () => ask(path.slice(0, -1), { fields: Object.fromEntries(names.map((n) => [n.x.name, { label: n.label.value.trim(), unit: n.unit.value.trim(), hidden: !n.shown.box.checked }])) }), { cls: 'main' })))),
      part(null, fold(t.makeSum, summary(name, fields))), part(null, fold(t.deleteOld, note(t.deleteOldNote), (() => { const d = input({ type: 'number', min: 1, value: 365 }); return row(field(t.olderThan, d), button(t.save, () => ask('automations', { name: `${t.deleteOld}: ${name}`, when: { on: 'time', every: 'day', at: '03:00' }, then: [{ do: 'delete', channel: name, days: Number(d.value) }] }), { cls: 'main', after: () => { location.hash = '#/automations'; } })); })())),
      part(null, fold(t.arrival, arrival(c, fields, path.slice(0, -1)))), part(null, fold(t.removeChannel, note(t.removeChannelNote), row(del(() => ask(path + 'remove', {}), { sure: `${t.removeChannel}: ${name}?`, after: () => { location.hash = '#/data'; } }))))];
  }
  const HOW = ['avg', 'max', 'min', 'sum', 'count'], howName = (k) => t[k === 'count' ? 'cnt' : k];
  function summary(name, fields) {
    const every = choose([['day', t.oneDay], ['hour', t.oneHour]], 'day', (v) => { into.value = name + (v === 'day' ? '_daily' : '_hourly'); }), into = input({ value: name + '_daily' }), fs = fields.map((f) => tick(f, true)), how = HOW.map((k) => tick(howName(k), ['avg', 'max', 'min'].includes(k)));
    return [note(t.sumNote), row(field(t.every, every), field(t.writeTo, into)), row(fs), row(how), row(button(t.save, () => ask('automations', { name: `${t.makeSum}: ${name}`, when: every.value === 'day' ? { on: 'time', every: 'day', at: '00:00' } : { on: 'time', every: 'hour', at: '00:00' }, then: [{ do: 'sum', channel: name, every: every.value, fields: fields.filter((_, i) => fs[i].box.checked), how: HOW.filter((_, i) => how[i].box.checked), into: into.value.trim() }] }), { cls: 'main', after: () => { location.hash = '#/automations'; } }))];
  }
  function arrival(c, fields, path) {
    const KINDS = ['remove', 'rename', 'set', 'calc', 'tags', 'drop', 'channel'], box = el('div');
    const add = (p = { do: 'remove' }) => {
      const r = el('div', { className: 'person' }), fill = el('div'), kind = choose(KINDS.map((k) => [k, t['p_' + k]]), p.do, (v) => make({ do: v })); let read;
      const make = (x) => { const f = input({ value: x.field ?? '' }), to = input({ value: x.to ?? '' }), v = input({ value: text(x.value) }), is = input({ value: x.is ?? '' }), only = conditions(x.if ? [x.if] : [], fields), k = x.do;
        fill.replaceChildren(row(...[['remove', 'rename', 'set', 'calc', 'tags'].includes(k) && field(t.field, f), ['rename', 'channel'].includes(k) && field(k === 'channel' ? t.channel : t.newName, to), k === 'set' && field(t.value, v), k === 'calc' && field(t.calculation, is)].filter(Boolean)), el('div', null, note(t.onlyIf), only));
        read = () => ({ do: k, ...(f.value ? { field: f.value.trim() } : {}), ...(to.value ? { to: to.value.trim() } : {}), ...(k === 'set' ? { value: typed(v.value) } : {}), ...(k === 'calc' ? { is: is.value } : {}), ...(only.read()[0] ? { if: only.read()[0] } : {}) }); };
      make(p); r.append(row(kind, small('×', () => { r.remove(); }, { after: null, done: '' })), fill); r.read = () => read(); box.append(r);
    };
    for (const p of c.process) add(p);
    return [note(t.arrivalNote), box, row(small(t.add, () => add(), { after: null, done: '' }), button(t.save, () => ask(path, { process: [...box.children].map((r) => r.read()) }), { cls: 'main', done: t.saved }))];
  }

  // ---- connections ----
  async function connections() {
    const c = await ask('connections'), days = input({ type: 'number', min: 1, value: c.days });
    const list = (kind, urls, words) => { const n = input(); return part(words[0], note(words[1]), urls.map((u) => el('div', { className: 'person' }, u.name && el('b', { textContent: u.name }), copyable(full(u.url)), row(el('span', { className: 'soft' }, at(u.created)), del(() => ask('connections/remove', { kind, id: u.id }), { sure: t.urlGone })))), fold(t.newUrl, row(field(t.place, n), button(t.add, () => ask('connections', { kind, name: n.value.trim() }))))); };
    return [note(t.secretNote), list('shared', c.shared, [t.shared, t.sharedNote]), list('connect', c.connect, [t.connect, t.connectNote]), part(t.accept, tick(t.accept, c.accept, (on) => ask('options', { accept: on }).then(() => say(t.saved), (e) => say(t.failed + e.message, 'bad'))), note(t.acceptNote), row(field(t.urlDays, days), button(t.save, () => ask('options', { urlDays: Number(days.value) }), { done: t.saved })))];
  }

  // ---- devices ----
  const dot = (d) => el('span', { className: 'dot' + (d.connected ? ' talking' : ''), title: d.connected ? t.connected : t.notConnected });
  async function devices(id) {
    if (id) return device(id);
    const have = (await ask('devices')).devices, i = input(), n = input(), to = whom(have, 'all'), items = pairs({}, [...new Set(have.flatMap((d) => Object.keys(d.settings)))]);
    let l = have; hears.push((m) => { for (const r of m.records ?? []) { const d = l.find((x) => x.id === r.device); if (d) d.seen = m.at; } });
    const box = el('div'), paint = () => box.replaceChildren(part(null, l.length ? table([t.device, t.tags, t.lastHeard, t.version], l.map((d) => [[dot(d), link('devices/' + d.id, d.name || d.identifier || d.id), d.guest && el('span', { className: 'soft', textContent: ` (${t.guest})` })], d.tags.map(chip), at(d.seen), d.version ?? ''])) : note(t.noDevices))); paint(); live((m) => m.records, paint, 5); live((m) => m.devices || m.device, async () => { l = (await ask('devices')).devices; paint(); }, 5);
    return [box,
      have.length > 0 && part(null, fold(t.together, note(t.togetherNote), row(field(t.target, to)), items, row(button(t.save, async () => t.setN((await ask('settings', { to: to.to(), set: items.read() })).devices), { cls: 'main' })))),
      have.length > 0 && part(null, fold(t.program, await programs(have))), part(null, fold(t.register, row(field(t.identifier, i), field(t.name, n), button(t.add, () => ask('devices', { identifier: i.value.trim(), name: n.value.trim() }))))), part(null, fold(t.files, await files()))];
  }
  const upload = (then) => { const f = input({ type: 'file' }); return [field(t.file, f), button(t.add, async () => { const x = f.files[0]; if (!x) return false; const r = await ask('files?name=' + encodeURIComponent(x.name), x, true); await then?.(r, x); }, { after: then ? null : draw })]; };
  async function files() { const { files: l } = await ask('files'); return [note(t.filesNote), l.length > 0 && table([t.file, t.size, t.url, ''], l.map((f) => [f.name, Math.ceil(f.size / 1024).toLocaleString(lang) + '\u00a0KB', small(t.copy, async () => { await navigator.clipboard.writeText(full(f.url)); }, { after: null, done: t.copied }), del(() => ask(`files/${f.id}/remove`, {}))])), row(upload())]; }
  async function programs(have, only) {
    const { files: l } = await ask('files'), f = choose(l.map((x) => [x.url, x.name]), l[0]?.url), v = input(), to = only ? null : whom(have, have[0]?.id);
    return [note(t.programNote), row(upload((r, x) => { f.prepend(el('option', { value: r.url, textContent: x.name })); f.value = r.url; })), row(field(t.file, f), field(t.version, v), to && field(t.target, to), button(t.send, () => ask('program', { to: only ?? to.to(), version: v.value.trim(), url: f.value && full(f.value) }), { cls: 'main' }))];
  }
  async function device(id) {
    let d = await ask('devices/' + id); const path = `devices/${id}`, result = (c) => (c.result === 'succeeded' ? el('span', { className: 'good', textContent: t.succeeded }) : c.result ? el('span', { className: 'bad', textContent: c.result === 'failed' ? t.failedC : t.timedOut }) : t.waiting);
    const again = (m) => m.device === id || m.devices, hand = (kind, x) => !d.manual[kind].includes(x) || confirm(t.byHandAsk(x));
    const top = await fresh(async (heard) => { if (!heard) d = await ask('devices/' + id); return [head('devices', d.name || d.identifier || d.id, undefined, dot(d)), part(null, table(null, [['ID', d.id], [t.identifier, d.identifier ?? '–'], [t.lastHeard, [at(d.seen), d.connected && ` (${t.connected})`]], (d.model || d.version) && [t.model, [d.model, d.version].filter(Boolean).join(' / ')], d.program && [t.sent, [d.program.version, ' ', small(t.takeBack, () => ask('program', { to: d.id, version: null }))]], [t.addedAt, at(d.created)], d.channels.length && [t.data, d.channels.map((c) => [link('data/' + encodeURIComponent(c), c), ' '])]].filter(Boolean)))]; }, again, 3);
    hears.push((m) => { if (m.records?.some((r) => r.device === id)) d.seen = m.at; }); live((m) => m.records?.some((r) => r.device === id), () => top.go(true), 3);
    const isNow = await fresh(async () => { const d = await ask(path); return d.state && [el('h3', { textContent: t.present }), table([t.item, t.wanted, t.present], [...new Set([...Object.keys(d.settings), ...Object.keys(d.state)])].map((k) => [k, text(d.settings[k]), el('td', { className: JSON.stringify(d.settings[k]) === JSON.stringify(d.state[k]) ? 'good' : 'bad', textContent: text(d.state[k]) })])), el('p', { className: 'soft' }, t.reported + ': ', at(d.stateAt))]; }, again, 1);
    let items = pairs(d.settings), shown = d.settings; const box = el('div', null, items); live(again, async () => { const now = (await ask(path)).settings; if (!box.contains(document.activeElement) && JSON.stringify(now) !== JSON.stringify(shown)) { shown = now; box.replaceChildren(items = pairs(now)); } }, 1);
    const save = async () => { const now = items.read(), was = (await ask(path)).settings, set = {}; for (const k of Object.keys(was)) if (!(k in now) && k in shown) set[k] = null; for (const [k, v] of Object.entries(now)) if (JSON.stringify(v) !== JSON.stringify(was[k])) set[k] = v; for (const k of Object.keys(set)) if (!hand('settings', k)) return false; await ask(path + '/settings', { set }); shown = (await ask(path)).settings; };
    const name = input({ placeholder: 'beep' }), args = input({ placeholder: '{}' }), time = input({ type: 'number', min: 1, value: 60 });
    const did = await fresh(async () => { const l = (await ask(path)).commands; if (l.some((c) => !c.result)) setTimeout(() => did?.isConnected && did.go(), 3000); return l.length > 0 && table([t.commands, t.time, ''], l.map((c) => [[c.name, Object.keys(c.args).length > 0 && el('span', { className: 'soft', textContent: ' ' + JSON.stringify(c.args) })], at(c.created), result(c)])); }, again, 1);
    const nm = input({ value: d.name ?? '' }), tags = input({ value: d.tags.join(', ') }), idn = input({ value: d.identifier ?? '' }), ms = input({ value: d.manual.settings.join(', ') }), mc = input({ value: d.manual.commands.join(', ') }), split = (x) => x.value.split(/[,、]/).map((y) => y.trim()).filter(Boolean);
    const own = d.channels.includes('_device') && (await ask('channels')).channels.find((c) => c.name === '_device'), w = own && kept.want({ id: own.id, channel: own.name, of: [id], not: own.fields.filter((f) => f.hidden).map((f) => f.name) }, 'week'); if (w) await kept.need([w]);
    const health = w && graphs(kept.series(w), new Map(own.fields.map((f) => [f.name, f])));
    return [top, part(t.setting, note(t.settingsNote), box, row(button(t.save, save, { cls: 'main', after: null, done: t.saved })), isNow),
      part(t.commands, note(t.commandsNote), row(field(t.name, name), field(t.args, args), field(t.timeout, time), button(t.send, async () => { if (!hand('commands', name.value.trim())) return false; await ask(path + '/commands', { name: name.value.trim(), args: args.value.trim() ? JSON.parse(args.value) : {}, timeout: Number(time.value) }); await did.go(); }, { cls: 'main', after: null, done: '' })), did),
      health && health.length > 0 && part(t.health, health), part(null, row(field(t.name, nm), field(t.tags, tags), button(t.save, () => ask(path, { name: nm.value, tags: split(tags) }), { cls: 'main', done: t.saved }))),
      part(null, fold(t.byHand, note(t.byHandNote), row(field(t.setting, ms), field(t.commands, mc), button(t.save, () => ask(path, { manual: { settings: split(ms), commands: split(mc) } }), { done: t.saved })))), part(null, fold(t.program, await programs(null, id))),
      part(null, fold(t.details, row(field(t.identifier, idn), button(t.save, () => ask(path, { identifier: idn.value.trim() }), { done: t.saved })), d.url && [note(t.revokeNote), row(small(t.revoke, () => ask(path + '/revoke', {}), { sure: t.revoke + '?' }))], d.identifier && [note(t.resetNote), row(small(t.reset, async () => { const r = await ask(path + '/reset', {}); location.hash = '#/devices/' + r.id; }, { sure: t.resetAsk, after: null }))], note(t.removeDeviceNote), row(small(t.removeDevice, () => ask(path + '/remove', {}), { sure: t.removeDevice + '?', after: () => { location.hash = '#/devices'; } }))))];
  }

  // ---- automations ----
  let dests = [], mail = null; const destName = (id) => dests.find((d) => d.id === id)?.name ?? '?';
  const told = (x, names) => { const to = (o) => (o === undefined || o === 'it' ? '' : ` → ${o === 'all' ? t.all : o.tag ?? names(o)}`); return x.do === 'set' ? `${t.a_set} ${Object.entries(x.items).map(([k, v]) => `${k} = ${v && v.opposite ? t.opposite : text(v)}`).join(', ')}${to(x.to)}` : x.do === 'command' ? `${t.a_command} ${x.name}${to(x.to)}` : x.do === 'notify' ? `${t.a_notify} “${x.text}”${x.to ? ` → ${destName(x.to)}` : ''}` : x.do === 'call' ? `${t.a_call} ${new URL(x.url).host}` : x.do === 'write' ? `${t.a_write}: ${x.channel}` : x.do === 'tag' ? `${t.a_tag} ${[...(x.add ?? []).map((k) => '+' + k), ...(x.remove ?? []).map((k) => '−' + k)].join(' ')}${to(x.to)}` : x.do === 'sum' ? `${t.a_sum}: ${x.channel} → ${x.into}` : `${t.a_delete}: ${x.channel} (${x.days})`; };
  const began = (w, names) => t['w_' + w.on] + (['record', 'state'].includes(w.on) ? `: ${w.channel}` : w.on === 'time' ? `: ${w.every === 'hour' ? t.hourly : t.daily} ${w.every === 'hour' ? ':' + (w.at ?? '00:00').slice(3) : w.at}${w.days?.length ? ' ' + w.days.map((x) => t.dayNames[x]).join('') : ''}` : w.on === 'stopped' ? `: ${w.minutes} ${t.minutes}` : '') + (w.of && w.of !== 'all' ? ` (${w.of.tag ?? names(w.of)})` : '');
  const fitsText = (c) => [...(c?.all ?? []).map((x) => `${x.field} ${x.op} ${text(x.value)}`), c?.for && `${t.forMin}: ${c.for}`, c?.none && `${t.noneMin}: ${c.none}`, c?.between && c.between.join('–'), c?.days?.length && c.days.map((x) => t.dayNames[x]).join('')].filter(Boolean).join(', ');
  const how = (r) => [r.what === 'waiting' ? t.h_waiting(r.minutes) : t['h_' + r.what] ?? r.what, r.field && el('span', { className: 'soft', textContent: ' — ' + t.wantedWas(r.field, text(r.value) || t.noValue, r.op, text(r.wanted)) }), r.from && el('span', { className: 'soft', textContent: ` — ${r.from}${r.what === 'refused' ? r.proven ? '' : ` (${t.notProven})` : r.subject ? `: ${r.subject}` : ''}` }), r.did?.some((x) => x.error) && el('span', { className: 'bad', textContent: ' — ' + r.did.filter((x) => x.error).map((x) => x.error).join('; ') }), r.read && !r.field && el('span', { className: 'soft', textContent: ' — ' + Object.entries(r.read).map(([k, v]) => `${k}: ${text(v) || t.noValue}`).join(', ') })];
  async function automations(id) {
    ({ destinations: dests, mail } = await ask('destinations'));
    const [{ devices: all }, { channels }] = await Promise.all([ask('devices'), ask('channels')]), names = (d) => { const x = all.find((y) => y.id === d); return x ? x.name || x.identifier : d; };
    if (id) { const a = id === 'new' ? null : (await ask('automations')).automations.find((x) => x.id === Number(id)); return [form(a, all, channels), a && await fresh(async () => { const { runs } = await ask(`automations/${id}/runs`); return part(t.history, runs.length ? table(null, runs.map((r) => [at(r.at), r.device ?? '', how(r)])) : note(t.none)); }, (m) => m.automation === a.id, 1)]; }
    return [row(button(t.newAutomation, () => { location.hash = '#/automations/new'; }, { cls: 'main', after: null, done: '' })), await fresh(async () => { const { automations: l } = await ask('automations'); return l.length ? l.map((a) => part(null, row(el('b', null, link('automations/' + a.id, a.name)), tick(a.on ? t.on : t.off, a.on, (on) => ask(`automations/${a.id}/on`, { on }).then(draw, (e) => say(t.failed + e.message, 'bad')))), el('p', null, began(a.when, names), fitsText(a.if) && ` → ${fitsText(a.if)}`, a.then.map((x) => [' → ', told(x, names)]), (a.until || a.back) && [el('br'), t.whenOver, a.until && ` (${fitsText(a.until)})`, (a.back ?? []).map((x) => [' → ', told(x, names)])]), a.going?.length > 0 && el('p', null, el('span', { className: 'chip', textContent: t.going }), ' ', a.going.map((g) => `${g.device ?? ''} (${t.sinceAt(when(g.since))})`).join(', ')), el('p', { className: 'soft' }, a.last && [at(a.last.at), ' ', how(a.last)], a.next && ` ${t.next}: ${when(a.next)}`))) : part(null, note(t.noAutomations)); }, (m) => m.automation || m.automations, 3)];
  }
  function form(a, all, channels) {
    const names = channels.map((c) => c.name), list = el('datalist', { id: 'channels' }, names.map((n) => el('option', { value: n }))), chan = (v = '') => { const i = input({ value: v }); i.setAttribute('list', 'channels'); return i; }, fieldsOf = (c) => channels.find((x) => x.name === c)?.fields.map((f) => f.name) ?? [], items = [...new Set(all.flatMap((d) => Object.keys(d.settings)))], num = (v, o) => input({ type: 'number', min: 0, step: 'any', value: v ?? '', ...o }), dayTicks = (have = []) => t.dayNames.map((n, i) => tick(n, have.includes(i))), daysOf = (l) => l.flatMap((x, i) => (x.box.checked ? [i] : []));
    const name = input({ value: a?.name ?? '' }), w = a?.when ?? { on: 'record', channel: names[0] }, c = a?.if ?? {}, trig = el('div'), chk = el('div'), acts = el('div'), reads = el('div'), backs = el('div'), untils = el('div'), flaps = note(t.flaps), about = note(''); let when_, if_, seen = () => {}, silent = () => false;
    const look = (x = { how: 'max' }) => { // a value read before the check
      const n = input({ value: x.name ?? '' }), from = choose([['channel', t.channel], ['setting', t.aSetting], ['state', t.aState]], x.setting !== undefined ? 'setting' : x.state !== undefined ? 'state' : 'channel', () => show()), ch = chan(x.channel ?? names[0]), f = input({ value: x.field ?? x.setting ?? x.state ?? '' }), of = whom(all, x.of ?? 'all'), span = choose([['newest', t.eachNewest], ...['today', 'yesterday', 'hour'].map((k) => [k, t[k]])], x.period ?? 'newest', () => show()), wi = num(x.within), how = choose(['max', 'min', 'avg', 'sum', 'count', 'last'].map((k) => [k, t['r_how_' + k]]), x.how ?? 'last'), heavy = note(t.heavy);
      const fl = el('datalist', { id: 'f' + Math.random().toString(36).slice(2) }), r = el('div', { className: 'person' }), parts = [field(t.channel, ch), field(t.period, span), field(t.within, wi)]; f.setAttribute('list', fl.id);
      const show = () => { const set = from.value !== 'channel'; parts[0].hidden = parts[1].hidden = set; parts[2].hidden = set || span.value !== 'newest'; heavy.hidden = set || span.value === 'newest'; fl.replaceChildren(...(set ? items : fieldsOf(ch.value)).map((v) => el('option', { value: v }))); };
      n.oninput = () => seen(); ch.onchange = show; show();
      r.append(row(field(t.name, n), small('×', () => { r.remove(); seen(); }, { after: null, done: '' })), row(field(t.readFrom, from), parts[0], field(t.fieldOr, f), fl, field(t.device, of)), row(parts[1], parts[2], field(t.together_, how)), heavy);
      r.name_ = () => n.value.trim(); r.read = () => ({ name: n.value.trim(), ...(from.value !== 'channel' ? { [from.value]: f.value.trim() } : { channel: ch.value.trim(), field: f.value.trim(), ...(span.value !== 'newest' ? { period: span.value } : Number(wi.value) ? { within: Number(wi.value) } : {}) }), ...(of.value !== 'all' ? { of: of.to() } : {}), how: how.value }); reads.append(r); seen();
    };
    const check = (on, channel) => { const cond = conditions(c.all ?? [], fieldsOf(channel)), f = num(c.for), n = num(c.none), b = input({ type: 'time', value: c.between?.[0]?.padStart(5, '0') ?? '' }), e = input({ type: 'time', value: c.between?.[1]?.padStart(5, '0') ?? '' }), d = dayTicks(c.days);
      chk.replaceChildren(...[cond, on === 'state' && row(field(t.forMin, f), field(t.noneMin, n)), row(field(t.between, b), field(t.and, e)), row(el('span', { className: 'soft', textContent: t.days }), d)].filter(Boolean));
      const MAILED = ['from', 'name', 'subject', 'text']; seen = () => { const l = [...reads.children].map((r) => r.name_()).filter(Boolean); cond.hidden = !l.length && !['record', 'state', 'webhook', 'mail'].includes(on); cond.querySelector('datalist').replaceChildren(...[...l, ...(on === 'mail' ? MAILED : ['record', 'state'].includes(on) ? fieldsOf(channel) : [])].map((v) => el('option', { value: v }))); }; seen(); silent = () => Boolean(on === 'state' && n.value);
      if_ = () => { const x = { ...(!cond.hidden && cond.read().length ? { all: cond.read() } : {}), ...(on === 'state' && f.value ? { for: Number(f.value) } : {}), ...(on === 'state' && n.value ? { none: Number(n.value) } : {}), ...(b.value && e.value ? { between: [b.value, e.value] } : {}), ...(daysOf(d).length ? { days: daysOf(d) } : {}) }; return Object.keys(x).length ? x : undefined; }; };
    const begin_ = (on, x = {}) => {
      const ch = chan(x.channel ?? names[0]), of = whom(all, x.of ?? 'all'), ev = choose([['day', t.daily], ['hour', t.hourly]], x.every ?? 'day'), tm = input({ type: 'time', value: (x.at ?? '07:00').padStart(5, '0') }), mn = num(x.minutes ?? 60); ch.onchange = () => check(on, ch.value);
      const fr = input({ value: (x.from ?? []).join(', '), placeholder: 'alarm@example.com' }), box = el('div'), open = el('p', { className: 'note', textContent: t.mailOpen }); let inbox = () => x.to ?? '';
      const opens = () => { open.hidden = Boolean(inbox() || fr.value.trim()); }, mails = async (to) => { const m = await ask('inboxes'), s = choose([['', m.mail ? t.anyMail(m.mail) : t.anyMailNone], ...m.inboxes.map((i) => [i.to, i.address ?? i.to])], to, () => show()), says = el('div'), show = () => { const i = m.inboxes.find((y) => y.to === s.value); says.replaceChildren(...(i?.kind === 'own' ? rule(i.address) : [])); opens(); }; inbox = () => s.value; box.replaceChildren(row(field(t.mailTo, s), field(t.mailFrom, fr)), says, open, fold(t.addInbox, addInbox(m.mail, mails))); show(); };
      if (on === 'mail') { fr.oninput = opens; mails(inbox()).catch((e) => say(t.failed + e.message, 'bad')); }
      trig.replaceChildren(on === 'mail' ? box : row(...(['record', 'state'].includes(on) ? [field(t.channel, ch), field(t.device, of)] : on === 'time' ? [field(t.every, ev), field(t.at, tm)] : on === 'stopped' ? [field(t.afterMin, mn), field(t.device, of)] : []))); check(on, ch.value);
      about.textContent = t['n_' + on] ?? ''; const alert = on === 'state'; $check.firstChild.textContent = alert ? t.alertIf : t.check; $check.children[1].hidden = alert; $then.firstChild.textContent = alert || on === 'stopped' ? t.alertDo : t.action; $back.hidden = !alert && on !== 'stopped'; settle(on);
      when_ = () => (['record', 'state'].includes(on) ? { on, channel: ch.value.trim(), ...(of.value !== 'all' ? { of: of.to() } : {}) } : on === 'time' ? { on, every: ev.value, at: tm.value } : on === 'stopped' ? { on, minutes: Number(mn.value), ...(of.value !== 'all' ? { of: of.to() } : {}) } : on === 'mail' ? { on, ...(inbox() ? { to: inbox() } : {}), ...(fr.value.trim() ? { from: fr.value.split(/[,、]/).map((z) => z.trim()).filter(Boolean) } : {}) } : { on });
    };
    const $check = part(t.check, note(t.checkNote), chk), $until = part(t.until, note(t.untilNote), untils, flaps), $then = part(t.action, acts, row(small(t.addAction, () => add({ do: 'notify' }), { after: null, done: '' }))), $back = part(t.whenOver, note(t.whenOverNote), backs, row(small(t.addAction, () => add({ do: 'notify' }, backs), { after: null, done: '' })));
    const until = conditions(a?.until?.all ?? [], [...new Set(channels.flatMap((x) => x.fields.map((f) => f.name)))]); untils.append(until);
    /** The recovery condition goes with a state that values tell of; without one, a value around the limit is told again and again. */
    const settle = (on = kind.value) => { $until.hidden = on !== 'state' || silent(); flaps.hidden = until.read().length > 0 || !(if_()?.all ?? []).some((x) => /[<>]/.test(x.op)); };
    for (const b of [chk, untils]) for (const e of ['input', 'change', 'click']) b.addEventListener(e, () => settle());
    const kind = choose(['record', 'state', 'time', 'webhook', 'mail', 'registered', 'stopped'].map((k) => [k, (k === 'mail' ? '💰 ' : '') + t['w_' + k]]), w.on, (v) => begin_(v)); begin_(w.on, w);
    const add = (x = { do: 'set' }, box = acts) => {
      const r = el('div', { className: 'person' }), fill = el('div'), words = (v) => v.split(/[,、]/).map((z) => z.trim()).filter(Boolean); let read;
      const make = (y) => { const k = y.do, to = whom(all, y.to ?? 'it', { it: true });
        if (k === 'set') { const p = pairs(y.items, items, [t.item, t.value], true); fill.replaceChildren(row(field(t.target, to)), p); read = () => ({ do: k, to: to.to(), items: p.read() }); }
        if (k === 'command') { const n = input({ value: y.name ?? '' }), g = input({ value: y.args ? JSON.stringify(y.args) : '', placeholder: '{}' }), s = num(y.timeout ?? 60), e = num(y.every); fill.replaceChildren(row(field(t.target, to), field(t.name, n), field(t.args, g), field(t.timeout, s)), row(field(t.pace, e))); read = () => ({ do: k, to: to.to(), name: n.value.trim(), args: g.value ? JSON.parse(g.value) : {}, timeout: Number(s.value), ...(Number(e.value) ? { every: Number(e.value) } : {}) }); }
        if (k === 'notify') { const x2 = input({ value: y.text ?? '' }), e = num(y.every), dt = choose([['', t.onlyHere], ...dests.map((d) => [String(d.id), d.name])], String(y.to ?? (a || y.text ? '' : dests[0]?.id ?? ''))), oc = chan(y.of?.channel), oh = num(y.of?.hours ?? 12); fill.replaceChildren(field(t.text, x2), note(t.textNote), row(field(t.dest, dt), field(t.repeat, e)), ...(dests.length ? [] : [el('p', { className: 'note' }, link('notifications', t.noDests))]), fold(t.ofChannel, row(field(t.channel, oc), field(t.hours, oh)))); read = () => ({ do: k, text: x2.value, ...(Number(dt.value) ? { to: Number(dt.value) } : {}), ...(Number(e.value) ? { every: Number(e.value) } : {}), ...(oc.value ? { of: { channel: oc.value.trim(), hours: Number(oh.value) } } : {}) }); }
        if (k === 'call') { const u = input({ value: y.url ?? '', placeholder: 'https://' }), m = choose(['POST', 'PUT', 'GET'].map((z) => [z, z]), y.method ?? 'POST'), h = input({ value: y.headers ? JSON.stringify(y.headers) : '', placeholder: '{}' }), b = el('textarea', { rows: 3, value: y.body === undefined ? '' : typeof y.body === 'string' ? y.body : JSON.stringify(y.body, null, 1), placeholder: '{"text": "{temp}"}' }), e = num(y.every), into = chan(y.into), kp = input({ value: y.keep ? JSON.stringify(y.keep) : '', placeholder: '{"rain": "daily.rain.0"}' }); fill.replaceChildren(note(t.callNote), row(field(t.url, u), field(t.method, m)), field(t.body, b), fold(t.details, field(t.headers, h), row(field(t.pace, e))), fold(t.keepAnswer, note(t.keepNote), row(field(t.writeTo, into), field(t.keepWhat, kp)))); read = () => ({ do: k, url: u.value.trim(), method: m.value, ...(h.value ? { headers: JSON.parse(h.value) } : {}), ...(b.value.trim() ? { body: typed(b.value) } : {}), ...(Number(e.value) ? { every: Number(e.value) } : {}), ...(into.value.trim() ? { into: into.value.trim(), ...(kp.value.trim() ? { keep: JSON.parse(kp.value) } : {}) } : {}) }); }
        if (k === 'write') { const ch = chan(y.channel), d = input({ value: y.data ? JSON.stringify(y.data) : '', placeholder: '{"who": "{who}"}' }); fill.replaceChildren(row(field(t.channel, ch), field(t.writeData, d))); read = () => ({ do: k, channel: ch.value.trim(), data: JSON.parse(d.value) }); }
        if (k === 'sum') { const ch = chan(y.channel), ev = choose([['day', t.oneDay], ['hour', t.oneHour]], y.every ?? 'day'), fs = input({ value: (y.fields ?? []).join(', ') }), hw = HOW.map((z) => tick(howName(z), (y.how ?? ['avg', 'max', 'min']).includes(z))), into = chan(y.into), tg = input({ value: y.by?.tags?.join(', ') ?? '' }), tf = field(t.whichTags, tg), by = choose([['each', t.byEach], ['all', t.byAll], ['tags', t.byTags]], y.by?.tags ? 'tags' : y.by ?? 'each', (v) => { tf.hidden = v !== 'tags'; }); tf.hidden = by.value !== 'tags'; fill.replaceChildren(row(field(t.channel, ch), field(t.every, ev), field(t.fields, fs), field(t.writeTo, into)), row(hw), row(field(t.onePer, by), tf)); read = () => ({ do: k, channel: ch.value.trim(), every: ev.value, fields: fs.value.split(/[,、]/).map((z) => z.trim()).filter(Boolean), how: HOW.filter((_, i) => hw[i].box.checked), into: into.value.trim(), ...(by.value === 'all' ? { by: 'all' } : by.value === 'tags' ? { by: { tags: words(tg.value) } } : {}) }); }
        if (k === 'delete') { const ch = chan(y.channel), d = num(y.days ?? 365); fill.replaceChildren(row(field(t.channel, ch), field(t.daysKept, d))); read = () => ({ do: k, channel: ch.value.trim(), days: Number(d.value) }); }
        if (k === 'tag') { const ad = input({ value: (y.add ?? []).join(', ') }), rm = input({ value: (y.remove ?? []).join(', ') }); fill.replaceChildren(row(field(t.target, to), field(t.tagsAdd, ad), field(t.tagsRemove, rm))); read = () => ({ do: k, to: to.to(), ...(words(ad.value).length ? { add: words(ad.value) } : {}), ...(words(rm.value).length ? { remove: words(rm.value) } : {}) }); } };
      const sel = choose(['set', 'command', 'notify', 'call', 'write', 'sum', 'delete', 'tag'].map((k) => [k, t['a_' + k]]), x.do, (v) => make({ do: v })); make(x);
      r.append(row(sel, small('×', () => { r.remove(); }, { after: null, done: '' })), fill); r.read = () => read(); box.append(r);
    };
    for (const x of a?.read ?? []) look(x);
    for (const x of a?.then ?? [{ do: 'set' }]) add(x);
    for (const x of a?.back ?? []) add(x, backs);
    const read = () => ({ name: name.value, when: when_(), ...(reads.children.length ? { read: [...reads.children].map((r) => r.read()) } : {}), if: if_(), then: [...acts.children].map((r) => r.read()), ...(!$back.hidden && backs.children.length ? { back: [...backs.children].map((r) => r.read()) } : {}), ...(!$until.hidden && until.read().length ? { until: { all: until.read() } } : {}) });
    settle();
    return [head('automations', a?.name ?? t.newAutomation), list, part(null, field(t.name, name)), a?.url && part(t.webhookUrl, copyable(full(a.url)), note(t.secretNote)), a?.when.on === 'mail' && part(t.mailSend, a.address ? copyable(a.address) : el('p', { className: 'note' }, link('settings', t.noMail))), part(t.trigger, row(kind), about, trig), part(t.reads, note(t.readsNote), reads, row(small(t.addRead, () => look(), { after: null, done: '' }))), $check, $until, $then, $back,
      row(button(t.save, () => ask('automations' + (a ? '/' + a.id : ''), read()), { cls: 'main', done: t.saved, after: a ? draw : async () => { location.hash = '#/automations/' + Math.max(...(await ask('automations')).automations.map((x) => x.id)); } }), a && button(t.run, () => ask(`automations/${a.id}/run`, {}), { after: null }), a && button(t.remove, () => ask(`automations/${a.id}/remove`, {}), { sure: t.sure, after: () => { location.hash = '#/automations'; } }))];
  }

  // ---- notifications ----
  const sentence = (n) => (n.say ? t.say[n.say[0]]?.(...n.say.slice(1)) ?? n.say.join(' ') : n.text);
  /** Why it did not arrive, in words, when this page knows them. */
  const WHY = { E_RECIPIENT_PLAN_RESTRICTED: t.x_recipient, E_RECIPIENT_NOT_ALLOWED: t.x_recipient, E_SENDER_DOMAIN_NOT_AVAILABLE: t.x_sender, E_SENDER_DOMAIN_NOT_CONFIGURED: t.x_sender, E_SENDER_NOT_VERIFIED: t.x_sender, E_DAILY_LIMIT_EXCEEDED: t.x_daily, noAddress: t.x_address, noBinding: t.x_binding, noBrowser: t.x_browser }, wrongWith = (e) => WHY[e] ?? e;
  /** May this browser be told? Everybody decides that for their own. */
  async function here(...more) {
    const can = 'serviceWorker' in navigator && 'PushManager' in window && isSecureContext, reg = can ? await navigator.serviceWorker.getRegistration() : null, sub = await reg?.pushManager.getSubscription();
    const bytes = (x) => Uint8Array.from(atob(x.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const allow = async () => { const { key } = await ask('push'); if ((await Notification.requestPermission()) !== 'granted') throw new Error(t.denied); await navigator.serviceWorker.register('sw.js'); const r = await navigator.serviceWorker.ready; await ask('notify/subscribe', await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }).then((x) => x.toJSON())); };
    return part(null, !can ? note(t.noPush) : sub ? row(el('span', { textContent: t.allowed }), small(t.stop, async () => { await ask('notify/unsubscribe', { endpoint: sub.endpoint }); await sub.unsubscribe(); })) : Notification.permission === 'denied' ? note(t.denied) : row(button(t.allow, allow, { cls: 'main' })), more);
  }
  async function notifications() {
    const n = await ask('notices');
    const open = n.asks.filter((a) => a.state === 'open');
    const { destinations: places, people, mail } = await ask('destinations'), hoursOf = (d) => [d.between?.join('–'), d.days?.length && d.days.map((x) => t.dayNames[x]).join('')].filter(Boolean).join(' ') || t.anyTime;
    const toWhom = (w) => (w.by === 'mail' ? w.to.join(', ') : w.by === 'call' ? w.host : `${t.browsers} (${w.people ? w.people.map((p) => people.find((x) => x.id === p)?.name ?? '?').join(', ') : t.allPeople})`);
    const place = (d) => { // one destination: in which ways, and when
      const name = input({ value: d?.name ?? '' }), own = tick(t.own, d ? d.own : !places.some((x) => x.own)), b = input({ type: 'time', value: d?.between?.[0] ?? '' }), e = input({ type: 'time', value: d?.between?.[1] ?? '' }), ds = t.dayNames.map((x, i) => tick(x, Boolean(d?.days?.includes(i)))), on = (l) => l.flatMap((x, i) => (x.box.checked ? [i] : [])), ways = el('div');
      const add = (w) => {
        const r = el('div', { className: 'person' }), fill = el('div'); let read;
        const make = (y) => {
          if (y.by === 'push') { const who = people.map((p) => tick(p.name, Boolean(y.people?.includes(p.id)))); fill.replaceChildren(...[people.length ? row(el('span', { className: 'soft', textContent: t.who }), who) : note(t.signFirst), y.browsers !== undefined && note(t.reach(y.browsers))].filter(Boolean)); read = () => ({ by: 'push', people: on(who).length ? on(who).map((i) => people[i].id) : null }); }
          else if (y.by === 'mail') { const to = input({ value: (y.to ?? []).join(', '), placeholder: 'you@example.com' }); fill.replaceChildren(field(t.addresses, to), mail ? note(t.mailWay) : el('p', { className: 'note' }, link('settings', t.noMail))); read = () => ({ by: 'mail', to: to.value.split(/[,、]/).map((z) => z.trim()).filter(Boolean) }); }
          else { const u = input({ placeholder: y.host ? t.urlKept(y.host) : 'https://' }), fm = choose([['text', 'Slack, Google Chat, Mattermost'], ['content', 'Discord'], ['plain', t.plainText]], y.form ?? 'text'); fill.replaceChildren(row(field(t.service, fm), field(t.url, u)), note(t.urlNote)); read = () => ({ by: 'call', form: fm.value, ...(y.id ? { id: y.id } : {}), ...(u.value.trim() ? { url: u.value.trim() } : {}) }); }
        };
        const sel = choose(['push', 'mail', 'call'].map((k) => [k, (k === 'mail' ? '💰 ' : '') + t['way_' + k]]), w.by, (v) => make({ by: v })); make(w);
        r.append(row(sel, small('×', () => { r.remove(); }, { after: null, done: '' })), fill); r.read = () => read(); ways.append(r);
      };
      for (const w of d?.ways ?? [{ by: 'push' }]) add(w);
      const went = (l) => l.map((x) => `${t['way_' + x.by]}${x.to ? ` ${x.to}` : ''}: ${x.error ? wrongWith(x.error) : t.wentOut}`).join(' / '), result = el('p', { className: 'note' });
      return [row(field(t.name, name)), el('h3', { textContent: t.ways }), ways, row(small(t.addWay, () => add({ by: places.length ? 'mail' : 'push' }), { after: null, done: '' })), row(field(t.between, b), field(t.and, e)), row(el('span', { className: 'soft', textContent: t.days }), ds), row(own),
        row(button(t.save, () => ask('destinations' + (d ? '/' + d.id : ''), { lang, name: name.value, own: own.box.checked, ways: [...ways.children].map((r) => r.read()), between: b.value && e.value ? [b.value, e.value] : null, days: on(ds) }), { cls: 'main', done: t.saved }), d && button(t.test, async () => { result.textContent = went((await ask(`destinations/${d.id}/test`, { lang })).sent); }, { after: null, done: '' }), d && button(t.remove, () => ask(`destinations/${d.id}/remove`, {}), { sure: t.sure })), result];
    };
    return [await here(),
      open.length > 0 && part(t.requests, open.map((a) => el('div', { className: 'person' }, el('p', null, el('b', { textContent: a.by.replace(/^api:/, '') }), ` ${t.wants} ${t['r_' + a.what]}`), el('p', { textContent: a.why }), el('pre', { textContent: JSON.stringify(a.body, null, 1) }), row(button(t.yes, () => ask('asks/' + a.id, { yes: true }), { cls: 'main' }), button(t.no, () => ask('asks/' + a.id, { yes: false })))))),
      await fresh(async () => { const l = (await ask('notices')).notices; return part(t.lately, l.length ? table(null, l.map((x) => [at(x.at), [x.title !== 'HubShip' && el('b', { textContent: x.title + ' ' }), sentence(x), Boolean(x.dest || x.quiet) && el('span', { className: 'soft', textContent: ` — ${[x.dest, x.quiet && t.quietNow].filter(Boolean).join(', ')}` }), x.sent.filter((y) => y.error).map((y) => el('div', { className: 'bad', textContent: `${t.notArrived}: ${[t['way_' + y.by], y.to, wrongWith(y.error)].filter(Boolean).join(', ')}` }))]])) : note(t.none)); }, (m) => m.notices, 1),
      part(t.dests, note(t.destsNote), !places.length && note(t.noDests), places.map((d) => fold(`${d.name} — ${[...d.ways.map(toWhom), hoursOf(d)].join(', ')}`, d.used.length > 0 && note(`${t.usedBy}: ${d.used.join(', ')}`), place(d))), fold(t.newDest, place()))];
  }

  // ---- dashboard ----
  const KINDS = [['soil', /soil|土/], ['level', /level|distance|水位|距離/], ['rain', /rain|雨/], ['co2', /co2|ppm|換気/], ['temp', /temp|°c|温度|気温/], ['water', /humid|water|leak|moist|湿|水/], ['door', /door|window|扉|ドア|窓/], ['motion', /motion|pir|presence|人感/], ['battery', /batt|volt|電池|電圧/], ['current', /current|power|watt|amp|kwh|電流|電力/], ['weight', /weight|重/], ['lamp', /light|lamp|lux|bright|明|照/], ['fan', /fan|wind|風|扇/], ['button', /button|press|ボタン/]];
  const kindOf = (...words) => { const w = words.join(' ').toLowerCase(); return 'i-' + (KINDS.find(([, x]) => x.test(w))?.[0] ?? 'chart'); };
  /** One device in one channel: what it said last. */
  const inTile = (v) => [el('div', { className: 'who' }, el('span', { textContent: v.name || v.channel }), el('span', { className: 'soft', textContent: [v.name && v.channel, clock(v.time)].filter(Boolean).join(' · ') })),
    el('div', { className: 'values' }, v.fields.filter((f) => !f.hidden && v.data[f.name] !== undefined && v.data[f.name] !== null && typeof v.data[f.name] !== 'object').map((f) => { const x = v.data[f.name], long = typeof x === 'string'; return el('span', null, pic(kindOf(f.name, f.label, f.unit)), el('span', null, el('small', { textContent: f.label || f.name }), el('b', { className: long ? 'long' : '' }, typeof x === 'number' ? Number(x.toPrecision(5)).toLocaleString(lang) : typeof x === 'boolean' ? (x ? t.yes : t.no) : x, f.unit && el('i', { textContent: f.unit })))); }))];
  const tile = (v) => (v.box = el('a', { href: '#/data/' + encodeURIComponent(v.channel) }, inTile(v)));
  const clock = (ms) => { const o = { timeZone: zone }, day = (x) => new Date(x).toLocaleDateString(lang, o); return new Date(ms).toLocaleString(lang, { ...o, ...(day(ms) === day(Date.now()) ? {} : { month: 'numeric', day: 'numeric' }), hour: '2-digit', minute: '2-digit' }); };
  async function dashboard() {
    const admin = me.role === 'admin', first = await ask(admin ? 'home?first' : 'cards'), { cards, channels: chs = [], list: devs = [] } = first, { name, band, photo } = me.look, hidden = new Map(chs.map((c) => [c.name, c.fields.filter((f) => f.hidden).map((f) => f.name)]));
    Object.assign(kept.names, first.names); for (const d of devs) kept.names[d.id] = d.name || d.identifier || d.id; if (admin) sweep(new Set(chs.map((c) => String(c.id)))); else sweep(new Set(cards.map((c) => c.key?.split('|')[0])));
    const about = (c, period) => kept.want({ id: c.key.split('|')[0], channel: c.channel, of: c.of, only: c.fields?.length ? c.fields : null, not: hidden.get(c.channel) ?? [], key: admin ? c.key : `${c.key}|${c.known.map((f) => f.name).join(',')}`, ...(admin ? {} : { card: c.id }) }, period);
    const stats = el('div', { className: 'stats' }), going = el('div'), now = el('div'), news = el('div'); let every = false;
    const stat = (to, icon, words, cls = '', title = undefined) => el('a', { href: '#/' + to, className: cls, title }, pic(icon), words);
    const paint = (h) => {
      stats.replaceChildren(...(h.devices.all ? [stat('devices', 'i-board', t.heardN(h.devices.heard, h.devices.all), '', t.heardNote)] : []), stat('automations', 'i-auto', h.going.length ? t.goingN(h.going.reduce((n, a) => n + a.going.length, 0)) : t.noGoing, h.going.length ? 'going' : ''), stat('notifications', 'i-bell', t.todayN(h.today)));
      going.replaceChildren(...(h.going.length ? [el('section', { className: 'alert' }, h2(t.goingOn), h.going.flatMap((a) => a.going.map((g) => el('p', null, link('automations/' + a.id, a.name), ' — ', g.device, g.since ? [' ', el('span', { className: 'soft' }, t.since(clock(g.since)))] : ''))))] : []));
      const few = every ? h.values : h.values.slice(0, 12);
      now.replaceChildren(...(h.values.length ? [h2(t.nowIs), el('div', { className: 'now' }, few.map(tile)), ...(few.length < h.values.length ? [row(button(t.showAll(h.values.length), async () => { every = true; paint(h); }, { after: null, done: '' }))] : [])] : []));
      news.replaceChildren(...(h.notices.length ? [part(t.lately, table(null, h.notices.map((x) => [at(x.at), [x.title !== 'HubShip' && el('b', { textContent: x.title + ' ' }), sentence(x)]])), el('p', null, link('notifications', t.all)))] : []));
    };
    if (admin) {
      let h = first; const again = async () => { h = await ask('home'); paint(h); }; paint(h); live((m) => m.notices || m.going, again, 1); live((m) => m.devices || m.device, again, 15); if (!chs.length) live((m) => m.channels || m.records, draw, 1);
      const touched = new Set(); let strange = false; // what arrives is put into the tiles; only what has none yet is asked for
      hears.push((m) => { for (const r of m.records ?? []) { if (r.channel.startsWith('_') || h.apart.includes(r.channel)) continue; const v = h.values.find((x) => x.channel === r.channel && x.device === r.device); if (!v || Object.keys(r.data).some((k) => !v.fields.some((f) => f.name === k))) strange = true; else if (r.time >= v.time) { v.time = r.time; v.data = r.data; touched.add(v); } } });
      live((m) => m.records && touched.size, () => { for (const v of touched) v.box?.replaceChildren(...inTile(v)); touched.clear(); }, 1); live((m) => m.records && strange, async () => { strange = false; await again(); }, 15);
    }
    const add = () => { const ttl = input(), c = choose(chs.map((x) => [x.name, x.name]), chs[0]?.name), f = input({ placeholder: t.allFields }), d = whom(devs, 'all'), p = choose(PERIODS.map((x) => [x, t[x]]), 'today'); return [row(field(t.title, ttl), field(t.channel, c), field(t.fields, f), field(t.device, d), field(t.period, p)), row(button(t.add, () => { const w = d.to(), fs = f.value.split(/[,、]/).map((x) => x.trim()).filter(Boolean); return ask('cards', { title: ttl.value.trim(), channel: c.value, period: p.value, ...(fs.length ? { fields: fs } : {}), ...(w === 'all' ? {} : w.tag ? { tags: [w.tag] } : { devices: [w] }) }); }, { cls: 'main' }))]; };
    const there = cards.filter((c) => c.key); await kept.need(there.map((c) => about(c, c.period))); // all of them in one question
    const drawn = await Promise.all(cards.map(async (c) => {
      let period = c.period; const box = await fresh(async () => { if (!c.key) return note(t.noRecords); const w = about(c, period); if (!kept.current(w)) await kept.need([w]); const g = kept.series(w); return g.count ? graphs(g, new Map(c.known.map((f) => [f.name, f])), cards.length > 1) : note(t.noRecords); }, (m) => [...(m.records ?? []), ...(m.again ?? [])].some((r) => r.channel === c.channel && (!c.of || !('device' in r) || c.of.includes(r.device))), 2);
      return el('section', null, row(h2(c.title || c.channel), choose(PERIODS.map((x) => [x, t[x]]), period, (v) => { period = v; box.go().catch((e) => say(t.failed + e.message, 'bad')); }), admin && del(() => ask(`cards/${c.id}/remove`, {}))), box);
    }));
    return [el('div', { className: 'band ' + (photo ? 'photo' : band) }, photo > 0 && el('img', { src: 'photo?v=' + photo, alt: '' }), el('div', { className: 'in' }, el('div', { className: 'words' }, el('p', { className: 'day', textContent: new Date().toLocaleDateString(lang, { timeZone: zone, month: 'long', day: 'numeric', weekday: 'long' }) }), el('h1', { className: own(name), textContent: name }), admin && stats), !photo && Object.assign(el('div', { className: 'scene' }, pic('s-home', '0 -16 460 206'))))),
      going, admin && !chs.length && el('div', { className: 'welcome' }, pic('i-antenna'), el('div', null, h2(t.start), note(t.noChannels), first.connect && [note(t.sendOnce), copyable(`curl -H 'Content-Type: application/json' -d '{"temp": 23.5, "humidity": 41}' '${full(first.connect)}/climate'`)], el('p', null, link('connections', t.startDevice)))),
      now, (cards.length > 0 || !admin) && h2(t.graphs), !cards.length && !admin && part(null, note(t.noCards)), el('div', { className: 'graphs' }, drawn, admin && chs.length > 0 && el('section', { className: 'add' }, fold(t.addCard, add()))), news, !admin && await here()];
  }

  // ---- addresses that receive mail ----
  const rule = (address) => { const [name, at] = address.split('@'), host = location.hostname.endsWith('.workers.dev') ? location.hostname.split('.')[0] : t.itsWorker; return [note(t.ruleNote), table(null, [[t.rulePattern, `${name} @ ${at}`], [t.ruleAction, 'Send to a Worker'], ['Worker', host]])]; };
  const addInbox = (mail, added) => {
    const word = input({ placeholder: t.wordAuto }), whole = input({ placeholder: 'power@' + (mail?.split('@')[1] ?? 'example.com') }), f = el('div'), kind = choose([['sub', t.inboxSub], ['own', t.inboxOwn]], mail ? 'sub' : 'own', () => show());
    const show = () => { const sub = kind.value === 'sub'; f.replaceChildren(row(field(t.kind, kind), sub ? field(t.word, word) : field(t.address, whole)), sub && !mail ? el('p', { className: 'note' }, link('settings', t.noMail)) : note(sub ? t.inboxSubNote : t.inboxOwnNote)); }; show();
    return [f, row(button(t.add, async () => { await added((await ask('inboxes', { to: kind.value === 'sub' ? '+' + word.value.trim() : whole.value.trim() })).to); }, { after: null, done: t.saved }))];
  };

  // ---- settings ----
  const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), un = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  async function makeKey(more = {}) {
    const o = await ask('passkey/start', more), c = await navigator.credentials.create({ publicKey: { ...o, challenge: un(o.challenge), user: { ...o.user, id: un(o.user.id), ...(more.name ? { name: more.name, displayName: more.name } : {}) }, excludeCredentials: o.excludeCredentials.map((x) => ({ ...x, id: un(x.id) })) } });
    await ask('passkey/finish', { ...more, clientDataJSON: b64(c.response.clientDataJSON), authenticatorData: b64(c.response.getAuthenticatorData()), publicKey: b64(c.response.getPublicKey()) });
  }
  async function signIn() { const o = await ask('signin/start', {}), c = await navigator.credentials.get({ publicKey: { ...o, challenge: un(o.challenge) } }); await ask('signin/finish', { id: c.id, clientDataJSON: b64(c.response.clientDataJSON), authenticatorData: b64(c.response.authenticatorData), signature: b64(c.response.signature) }); }
  /** A picture, made small in this browser: it is drawn anew, so nothing else of the file goes along. */
  const drawnAs = async (file, w, h, type) => {
    const url = await new Promise((done, no) => { const r = new FileReader(); r.onload = () => done(r.result); r.onerror = () => no(r.error); r.readAsDataURL(file); }), img = new Image(); img.src = url; await img.decode().catch(() => { throw new Error(t.noPicture); });
    const iw = img.naturalWidth || w, ih = img.naturalHeight || h, k = h ? Math.min(w / iw, h / ih) : Math.min(1, w / iw), c = el('canvas', { width: h ? w : Math.round(iw * k), height: h ?? Math.round(ih * k) }); c.getContext('2d').drawImage(img, (c.width - iw * k) / 2, (c.height - ih * k) / 2, iw * k, ih * k);
    return { type, data: c.toDataURL(type, 0.82).split(',')[1] };
  };
  const wear = (look) => { me.look = look; for (const l of document.querySelectorAll('link[rel$=icon]')) l.href = l.href.split('?')[0] + '?v=' + look.icon; };
  const face = () => (me.look.icon ? el('img', { src: 'icon?v=' + me.look.icon, alt: '' }) : pic('logo')), brand = () => [face(), el('span', { className: own(me.look.name), textContent: me.look.name })];
  function looks() {
    const { name, band, photo, icon } = me.look, n = input({ value: name }), dress = async (x) => { wear((await ask('look', x)).look); await draw(); say(t.saved); }, wrong = (e) => say(t.failed + e.message, 'bad');
    const choosePicture = (words, key, ...size) => { const f = input({ type: 'file', accept: 'image/*' }); f.onchange = () => f.files[0] && drawnAs(f.files[0], ...size).then((x) => dress({ [key]: x })).catch(wrong); return field(words, f); };
    return part(t.look, note(t.lookNote), row(field(t.name, n), button(t.save, () => dress({ name: n.value }), { after: null, done: t.saved })),
      el('h3', { textContent: t.icon }), row(el('span', { className: 'iconNow' }, face()), choosePicture(t.iconFile, 'icon', 256, 256, 'image/png'), icon > 0 && button(t.asBefore, () => dress({ icon: null }), { after: null, done: t.saved })),
      el('h3', { textContent: t.banner }), el('div', { className: 'swatches' }, ['sun', 'sky', 'leaf', 'rose', 'night'].map((b) => { const x = el('button', { type: 'button', className: b, ariaLabel: t['b_' + b], title: t['b_' + b], ariaPressed: String(!photo && b === band) }); x.onclick = () => dress({ band: b, photo: null }).catch(wrong); return x; }), photo > 0 && el('button', { type: 'button', ariaLabel: t.bannerOwn, title: t.bannerOwn, ariaPressed: 'true' }, el('img', { src: 'photo?v=' + photo, alt: '' }))),
      row(choosePicture(t.bannerFile, 'photo', 1600, undefined, 'image/jpeg')));
  }
  async function settings() {
    const [s, m] = await Promise.all([ask('settings'), ask('inboxes')]), zones = Intl.supportedValuesOf('timeZone'), z = input({ value: s.zone }), list = el('datalist', { id: 'zones' }, zones.map((x) => el('option', { value: x }))); z.setAttribute('list', 'zones');
    const once = el('div'), show = (words, url) => { once.replaceChildren(el('section', { className: 'once' }, note(words), copyable(url))); once.scrollIntoView({ block: 'center' }); };
    const kn = input(), kc = choose(['look', 'move', 'ai-look', 'ai-move'].map((k) => [k, t['k_' + k]]), 'look'), sn = input(), sv = input({ type: 'password' }), hn = input(), yn = input(), pn = input(), pr = choose([['viewer', t.viewer], ['admin', t.admin]], 'viewer'), ml = input({ value: s.mail ?? '', placeholder: 'hubship@example.com' }), bk = input({ type: 'datetime-local' }), rf = input({ type: 'file' });
    const ver = el('div'), mine = el('span'), MB = (n) => (n / 1e6).toFixed(1) + '\u00a0MB'; kept.size().then((n) => mine.replaceChildren(n === null ? '' : MB(n)));
    ask('updates').then((u) => ver.replaceChildren(el('p', null, u.version, u.known && ' — ' + (u.waiting.length ? t.newerIs(u.waiting.at(-1).version) : t.newest))), () => {});
    return [once, looks(), part(t.zone, note(t.zoneNote), list, row(field(t.zone, z), button(t.save, () => ask('options', { zone: z.value.trim() }), { done: t.saved, after: begin }))), part(t.room, table(null, [[t.inHubShip, MB(s.size), ''], [t.inBrowser, mine, small(t.remove, () => kept.forget(), { sure: t.emptyAsk })]]), note(t.inBrowserNote),
        el('h3', { textContent: t.usage }), note(t.usageNote), el('p', null, el('a', { href: 'https://dash.cloudflare.com/?to=/:account/workers/durable-objects', target: '_blank', rel: 'noopener noreferrer', textContent: t.usageLink + ' ↗' }))),
      part(t.keys, note(t.keysNote), s.keys.length > 0 && table(null, s.keys.map((k) => [k.name, t['k_' + k.can], at(k.created), del(() => ask('keys/remove', { id: k.id }))])), row(field(t.name, kn), field(t.can, kc), button(t.add, async () => { const r = await ask('keys', { name: kn.value.trim(), can: kc.value }); await draw(); document.querySelector('.slot')?.show(t.once, full(r.url)); }, { after: null, done: '' }))),
      part(t.secrets, note(t.secretsNote), s.secrets.length > 0 && table(null, s.secrets.map((x) => [x.name, at(x.created), del(() => ask('secrets/remove', { name: x.name }))])), row(field(t.name, sn), field(t.value, sv), button(t.save, () => ask('secrets', { name: sn.value.trim(), value: sv.value }), { done: t.saved })), el('h3', { textContent: t.hosts }), s.hosts.map((x) => row(el('span', { textContent: x }), del(() => ask('hosts/remove', { host: x })))), row(field(t.host, hn), button(t.add, () => ask('hosts', { host: hn.value.trim() })))),
      part(t.mail, el('p', null, chip('💰 ' + t.paid)), note(t.mailNote), el('details', { open: Boolean(s.mail || m.inboxes.length) }, el('summary', { textContent: t.mailUse }), el('ol', null, t.mailSteps.map((x) => el('li', { textContent: x }))), row(field(t.mailAddress, ml), button(t.save, () => ask('options', { mail: ml.value }), { done: t.saved })),
        el('h3', { textContent: t.inboxes }), note(t.inboxesNote), m.inboxes.map((i) => el('div', { className: 'person' }, row(el('code', { textContent: i.address ?? i.to }), el('span', { className: 'soft', textContent: i.used.length ? i.used.join(', ') : t.notUsed }), !i.used.length && del(() => ask('inboxes/remove', { to: i.to }))), i.kind === 'own' && fold(t.ruleAt, rule(i.address)))), fold(t.addInbox, addInbox(s.mail, draw)))),
      s.open ? part(t.signIn, note(t.openNote), row(field(t.yourName, yn), button(t.makeKey, () => makeKey({ name: yn.value.trim() }), { after: begin })))
        : [part(t.signIn, el('h3', { textContent: t.myKeys }), table(null, s.passkeys.map((k) => [at(k.created), at(k.used), s.passkeys.length > 1 && del(() => ask('passkey/remove', { id: k.id }))])), s.passkeys.length < 2 && note(t.twoKeys), row(button(t.addKey, () => makeKey()), button(t.signOut, () => ask('signout', {}), { after: begin, done: '' }), button(t.noSignIn, () => ask('people/off', {}), { sure: t.noSignInAsk, after: begin }))),
          part(t.people, table(null, s.people.map((p) => [p.name, t[p.role], p.invited ? t.invited : at(p.used), [small(t.invite, async () => { const r = await ask('people/invite', { id: p.id }); show(t.inviteLink, location.href.split('#')[0] + '#invite=' + r.code); }, { after: null, done: '' }), ' ', del(() => ask('people/remove', { id: p.id }))]])), row(field(t.name, pn), field(t.role, pr), button(t.invite, async () => { const r = await ask('people', { name: pn.value.trim(), role: pr.value }); await draw(); document.querySelector('.slot')?.show(t.inviteLink, location.href.split('#')[0] + '#invite=' + r.code); }, { after: null, done: '' })))],
      part(t.consoleUrl, row(button(t.newConsole, async () => { location.replace(full((await ask('door', {})).url) + '/#/settings'); return false; }, { sure: t.newConsoleAsk }))),
      part(t.backup, note(t.exportNote), row(button(t.exportAll, () => { open('api/export', '_self'); }, { after: null, done: '' })), fold(t.restore, note(t.restoreNote), row(rf, button(t.restore, async () => { if (!rf.files[0]) return false; await ask('import', rf.files[0], true); }, { after: begin }))), fold(t.back, note(t.backNote), row(field(t.time, bk), button(t.back, async () => { await ask('back', { at: bk.value }); await new Promise((r) => setTimeout(r, 2000)); }, { sure: t.backAsk, after: begin })))),
      part(t.update, ver), part(null, fold(t.log, table(null, s.log.map((x) => [at(x.at), x.who?.replace(/^automation:/, t.automationBy + ': ').replace(/^api:/, t.api + ': ') ?? '', x.what, el('td', { className: 'long', textContent: Object.entries(x.detail).map(([k, v]) => `${k}: ${text(v)}`).join(', ') })]))))].concat(Object.assign(el('div', { className: 'slot', hidden: true }), { show }));
  }

  // ---- the page ----
  const PARTS = { dashboard, data, connections, devices, automations, notifications, settings };
  let turn = 0;
  async function draw() {
    const mine = ++turn, [, first, ...rest] = location.hash.split('/'), allowed = me.role === 'admin' ? Object.keys(PARTS) : ['dashboard'], name = allowed.includes(first) ? first : allowed[0]; hears = []; wakes = []; await kept.tidy(); if (mine !== turn) return;
    let page; try { page = [await PARTS[name](...rest)].flat(5).filter(Boolean); } catch (e) { if (!me) return; page = [note(t.failed + e.message, 'bad')]; }
    if (mine !== turn) return; let nav; const band = page[0]?.classList?.contains('band') ? page.shift() : null;
    const tips = [me.first && el('section', { className: 'once' }, note(t.bookmark)), me.role === 'admin' && !me.zoneSet && Intl.DateTimeFormat().resolvedOptions().timeZone !== 'UTC' && el('section', { className: 'once' }, note(t.zoneAsk(Intl.DateTimeFormat().resolvedOptions().timeZone)), row(small(t.useThis, () => ask('options', { zone: Intl.DateTimeFormat().resolvedOptions().timeZone }), { after: begin })))];
    root.replaceChildren(el('header', null, el('div', { className: 'in' }, el('a', { href: '#/' + allowed[0], className: 'brand' }, brand()), nav = el('nav', null, allowed.map((p) => el('a', { href: '#/' + p, className: p === name ? 'here' : '', ariaCurrent: p === name ? 'page' : 'false' }, pic(ICONS[p]), t[p])), me.role !== 'admin' && small(t.signOut, () => ask('signout', {}), { after: begin, done: '' })))), band ?? '', el('main', null, tips.filter(Boolean), name !== 'dashboard' && !rest[0] && head(name, t[name], t['d_' + name]), page));
    const here = nav.querySelector('.here'); nav.scrollLeft = here.offsetLeft - (nav.clientWidth - here.offsetWidth) / 2;
    document.title = [name !== 'dashboard' && ((rest[0] && rest[0] !== 'new' && document.querySelector('h1')?.textContent) || t[name]), me.look.name].filter(Boolean).join(' — ');
  }
  async function begin() {
    let s; try { s = await fetch('api/state').then((r) => { if (r.status === 404) kept.forget(); return r.ok ? r.json() : Promise.reject(new Error(t.offline)); }); } catch (e) { root.replaceChildren(el('main', { className: 'door' }, note(e.message, 'bad'))); return; }
    const door = (...x) => { root.replaceChildren(el('main', { className: 'door' }, el('div', { className: 'brand' }, brand()), x)); document.title = s.look.name; }; if (!me) me = { look: s.look }; wear(s.look);
    if (invite && !me.role) { history.replaceState(null, '', '#/'); door(h2(t.welcome), note(t.enterNote), button(t.makeKey, () => makeKey({ code: invite }), { cls: 'main', after: () => location.reload() })); return; }
    if (!s.in) { hangUp(); await kept.forget(); door(note(t.enterNote), button(t.enter, signIn, { cls: 'main', after: begin, done: '' })); me = null; return; }
    me = { ...s.me, look: s.look, first: s.first, zoneSet: s.zoneSet }; zone = s.zone; await Promise.all([kept.begin(s.good, s.zone, s.now), Promise.race([listen(), new Promise((r) => setTimeout(r, 2000))])]); await draw();
  }
  addEventListener('hashchange', () => { if (me) { scrollTo(0, 0); draw(); } });
  begin();
}
