// The script of the screen. It runs in the browser: core/src/screen.js hands it over as text, with the words (words.js).
// So nothing outside this one function can be used in it, and it is written as the browser reads it.
//
// How it is built:
//   - The address says where you are: #/<Namespace>/<tab>/<id>…  Each tab is a function that loads what it needs and
//     returns another that builds the page from it. So a page is never half built, and a slow answer never lands on
//     a page that has been left.
//   - What was loaded lies in `model`. The place tells this page at once what happens there (a WebSocket), and that is
//     put into the model; the parts of the page that show it are drawn again, and nothing is asked for a second time.
//     What is being typed is never touched.
//   - Whether someone may do a thing is decided by the place, each time. Here it is only not offered.
export function app(T, SAYS, EVENTS, GRAPH) {
  const lang = (navigator.language || 'en').startsWith('ja') ? 'ja' : 'en', t = T[lang];
  const root = document.getElementById('app'), base = location.origin + location.pathname;
  // What stands before a key in an address: this page lives one step below it (…/<door>/). With every path of the product
  // under one word (a trial, index.js), that word is in it.
  const front = new URL('..', base).href.replace(/\/$/, '');
  document.documentElement.lang = lang; document.title = t.title;

  // ---- building a page ----
  const flat = (kids) => kids.flat(9).filter((k) => k !== null && k !== undefined && k !== false && k !== '');
  const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...flat(kids)); return e; };
  const text = (words, className = '') => el('p', { textContent: words, className });
  const note = (words) => text(words, 'note');
  const section = (title, ...kids) => el('section', null, title && el('h2', { textContent: title }), kids);
  const fold = (title, ...kids) => el('details', null, el('summary', { textContent: title }), kids);
  const row = (...kids) => el('div', { className: 'row' }, kids);
  const field = (label, control) => el('label', { className: 'field' }, label, control);
  const input = (props) => el('input', { type: 'text', autocomplete: 'off', ...props });
  const select = (options, value, props) => { const s = el('select', props, options.map(([v, label]) => el('option', { value: v, textContent: label }))); if (value !== undefined) s.value = value; s.dataset.was = s.value; return s; };
  const tick = (label, props) => { const box = el('input', { type: 'checkbox', ...props }); return [el('label', { className: 'tick' }, box, label), box]; };
  const link = (label, ...to) => el('a', { href: hash(...to), textContent: label });
  const table = (rows, empty = t.none) => (rows.length ? el('div', { className: 'scroll' }, el('table', null, rows.map((cells) => el('tr', null, cells.map((c) => (c instanceof Node && c.tagName === 'TD' ? c : el('td', null, c))))))) : note(empty));
  const cell = (className, ...kids) => el('td', { className }, kids);
  const chip = (words) => el('span', { className: 'chip', textContent: words });
  const known = (id, words) => el('datalist', { id }, [...new Set(words)].sort().map((value) => el('option', { value })));

  // ---- the hub's own sentences, in this language (says.js) ----
  const rules = SAYS[lang].map(([a, b]) => [new RegExp(a), b]);
  const say = (words) => rules.reduce((s, [a, b]) => s.replace(a, b), String(words ?? ''));
  const notice = (n) => (n.flow?.[0] === 'r' ? say(n.text) : n.flow?.[0] === 'a' ? n.text.replace(/^Asks: /, say) : n.text); // a Workflow's text is a person's; what an AI asks is its own
  const happened = (e) => (e.kind === 'device' ? e.type : EVENTS[lang][e.type] ?? e.type);

  // ---- time and values, as people read them ----
  let ahead = 0; // how far the clock of the place is ahead of this browser's
  const now = () => Date.now() / 1000 + ahead;
  const when = (s) => (s ? new Date(s * 1000).toLocaleString(lang, { dateStyle: 'short', timeStyle: 'short' }) : t.never);
  const whenMs = (ms) => when(ms && ms / 1000);
  const ago = (s) => { if (!s) return t.never; const d = Math.max(0, now() - s), [n, unit] = d < 60 ? [d, t.seconds] : d < 3600 ? [d / 60, t.min] : d < 172800 ? [d / 3600, t.hour] : [d / 86400, t.dayUnit]; return d < 5 ? t.now : Math.floor(n) + unit + t.ago; };
  const time = (s) => el('time', { textContent: ago(s), title: when(s) });
  const show = (v) => (v === undefined || v === null ? '\u2014' : typeof v !== 'string' ? JSON.stringify(v) : /^x[0-9a-f]{32}$/.test(v) ? model.files?.find((f) => f.id === v)?.name ?? v.slice(0, 8) + '\u2026' : v); // a file, by its name
  const number = (v) => (typeof v === 'number' ? v.toLocaleString(lang, { maximumSignificantDigits: 5, useGrouping: Math.abs(v) >= 10000 }) : show(v));
  /** What someone typed: true, 21.5, "on", or JSON. */
  const read = (s) => { const v = s.trim(); if (/^(true|false|null|-?\d+(\.\d+)?)$/.test(v) || /^[[{"]/.test(v)) return JSON.parse(v); return v; };
  const need = (control, label) => { const v = control.value.trim(); if (!v) throw new Error(t.blank + label); return v; };
  const tagsOf = (s) => [...new Set(s.split(/[,、]/).map((x) => x.trim()).filter(Boolean))];

  // ---- talking to the hub ----
  let me = null, at = {}, model = {}, parts = [], shown = null, turns = 0;
  let sideBySide = null; // a trial: one value, place by place (the last answer; it stays while the page is drawn anew)
  async function api(path, body) {
    const r = await fetch('api/' + path, body === undefined ? {} : { method: 'POST', body: body instanceof Blob ? body : JSON.stringify(body) });
    const data = await r.json().catch(() => ({})), theirs = Date.parse(r.headers.get('Date')) / 1000 - Date.now() / 1000;
    if (Number.isFinite(theirs)) ahead = Math.abs(theirs) < 3 ? 0 : theirs;
    if (r.status === 503) throw new Error(data.error === 'quota' ? t.quota + when(now() + data.retry) : '503');
    if (!r.ok) throw Object.assign(new Error(say(data.error || r.status)), { status: r.status });
    return data;
  }
  const inPlace = (path, body) => api('namespaces/' + at.ns + (path ? '/' + path : ''), body);
  const LISTS = { devices: 'devices', datasets: 'datasets', flows: 'flows', boards: 'boards', notices: 'notices', desired: 'said', guards: 'guards', joining: 'keys', apps: 'apps', events: 'events', files: 'files', rollouts: 'rollouts', asks: 'asks', asked: 'asked' };
  const load = (...names) => { const m = model; return Promise.all(names.map(async (n) => { m[n] = (await inPlace(n === 'asked' ? 'flows/asked' : n))[LISTS[n]]; })); }; // asked (a trial): what Workflows ask people now
  const can = (level) => ['see', 'use', 'edit', 'owner'].indexOf(at.can) >= ['see', 'use', 'edit', 'owner'].indexOf(level);

  // ---- what the last action did ----
  const saying = el('div', { id: 'said', role: 'status' }); let fading;
  function tell(good, words) {
    clearTimeout(fading);
    saying.replaceChildren(...(words ? [text(words, good ? 'good' : 'bad')] : []));
    if (good) fading = setTimeout(() => saying.replaceChildren(), 6000);
  }
  /** Does something, says how it went, and draws the page anew. When it did not work, what was typed stays. */
  // "Done" is said when the page is new: whoever reads it and goes on typing must not have it wiped away.
  const act = (fn) => async (event) => {
    const by = event.currentTarget; by.disabled = true; tell(); shown = null;
    try { const more = await fn(); if (await draw() !== false) tell(true, [t.done, typeof more === 'string' && more].filter(Boolean).join(' ')); } catch (e) {
      if (e === null) tell(); else tell(false, t.failed + e.message); // null: they thought better of it
      by.disabled = false;
      if (by.matches('select, input')) draw(); // it shows what is, not what was wished for
    }
  };
  /** Does something that changes nothing here: only a failure is told. */
  const quiet = (fn) => async (event) => { const by = event.currentTarget; by.disabled = true; tell(); try { await fn(); } catch (e) { tell(false, t.failed + e.message); } by.disabled = false; };
  const button = (label, fn, props) => el('button', { type: 'button', textContent: label, onclick: act(fn), ...props });
  const danger = (label, question, fn, props) => el('button', { type: 'button', textContent: label, onclick: (e) => { if (confirm(question)) act(fn)(e); }, ...props });
  /** Something that is shown once, and never again: a key, an invitation. */
  const once = (words, lines, after) => { shown = { words, lines, after }; };
  const shownBox = () => shown && el('section', { className: 'once' }, text(shown.words + ' ' + t.shownOnce, 'good'),
    shown.lines.map((l) => row(el('pre', { textContent: l }), el('button', { className: 'small', textContent: t.copy, onclick: async (e) => { const b = e.currentTarget; await navigator.clipboard.writeText(l); b.textContent = t.copied; } }))), shown.after && note(shown.after));

  // ---- parts that are drawn again when something is heard ----
  function part(make) { const box = el('div', { className: 'part' }); box.again = () => box.replaceChildren(...flat([make()])); box.again(); parts.push(box); return box; }
  let held = false, soon = null;
  addEventListener('pointerdown', () => { held = true; }); addEventListener('pointerup', () => { setTimeout(() => { held = false; }, 100); }); addEventListener('pointercancel', () => { held = false; });
  function refresh() {
    if (held) return later(); // a button must not change under the finger
    for (const b of parts) /* nor a graph that is being read */ if (!b.contains(document.activeElement) && !b.querySelector('.tip:not([hidden])') && getSelection().isCollapsed) b.again();
  }
  function later() { soon ??= setTimeout(() => { soon = null; refresh(); }, 1000); }
  setInterval(() => { if (!document.hidden) refresh(); }, 30_000); // "3 minutes ago" becomes 4
  addEventListener('resize', later);

  let ear = null, earFor = '', falls = 0;
  function listen() {
    if (!at.ns || !me?.signedIn) { earFor = ''; ear?.close(); ear = null; return; }
    if (ear && earFor === at.ns && ear.readyState < 2) return;
    const old = ear; ear = null; old?.close();
    earFor = at.ns;
    const mine = ear = new WebSocket(base.replace(/^http/, 'ws') + 'api/namespaces/' + at.ns + '/live');
    mine.onopen = () => { if (falls) { falls = 0; renew(); } }; // something may have happened meanwhile
    mine.onmessage = ({ data }) => { if (data === 'pong') return; const m = JSON.parse(data); if (m.bye) draw(); else heard(m); };
    mine.onclose = () => { if (ear !== mine) return; ear = null; setTimeout(() => { if (!ear) listen(); }, Math.min(60_000, 1000 * 2 ** falls++)); };
  }
  setInterval(() => { if (ear?.readyState === 1 && !document.hidden) ear.send('ping'); }, 50_000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !ear) { falls ||= 1; listen(); } });
  const typing = () => [...root.querySelectorAll('main input, main textarea, main select')].some((e) => (e.matches('select') ? e.value !== (e.dataset.was ?? e.value) : e.type === 'checkbox' ? e.checked !== e.defaultChecked : e.value !== (e.dataset.was ?? '') && e.value !== e.defaultValue)) || Boolean(document.activeElement?.matches('input, textarea, select'));
  function heard(m) {
    const d = model.devices?.find((x) => x.id === m.device);
    if (d) { if (m.online !== undefined) d.online = m.online; if (m.state) d.state = m.state; if (m.online !== false) d.seen = now(); }
    if (m.can && at.tab === 'devices' && at.rest?.[0] === m.device && !typing()) return void draw(true); // a trial: what it can do has changed while its page is open
    const s = model.datasets?.find((x) => x.id === m.dataset);
    if (s && !(s.names[m.name]?.t > m.t)) s.names[m.name] = { device: m.device, t: m.t, v: m.v };
    for (const g of model.graphs ?? []) if (g.points && g.name === m.name) { const k = m.dataset + ' ' + m.device; if (g.names?.has(k)) g.points.push([m.t, m.v, k]); else if (g.set === m.dataset) g.points.push([m.t, m.v, m.device]); }
    if (m.notice) model.notices?.unshift(m.notice);
    if (m.asks && model.asks) model.asks = m.asks;
    if (m.asked && model.asked) model.asked = m.asked;
    if (m.rollouts && model.rollouts) model.rollouts = m.rollouts;
    if (m.show) for (const b of model.boards ?? []) if (m.show[b.board.name]) b.rows = m.show[b.board.name];
    if (((m.device && model.devices && !d) || (m.dataset && model.datasets && !s)) && !typing()) renew(); else later(); // someone new
  }
  /** Draws anew without being asked: never over a page that was asked for, nor over what is being typed. */
  let asked = false;
  const renew = () => { if (asked) setTimeout(renew, 300); else if (!typing()) draw(true); };

  // ---- who is meant ----
  const tagsHere = () => [...new Set(model.devices.flatMap((d) => d.tags))].sort((a, b) => a.localeCompare(b, lang));
  const members = (to) => model.devices.filter((d) => !d.waiting && (to === 'all' || (Array.isArray(to) ? to.every((x) => d.tags.includes(x)) : to === d.id)));
  const nameOf = (id) => (id === 'hand' ? t.byPerson : model.devices?.find((d) => d.id === id)?.name ?? id);
  const called = (to) => (to === 'all' ? t.all : to === 'this' ? t.itself : Array.isArray(to) ? to.join(' + ') : nameOf(to));
  /** Only a person may do these (the owner has marked them): so ask that person once more. */
  function sure(to, names) {
    const l = members(to), hit = names.filter((n) => model.guards.some((g) => g.name === n && members(g.to).some((d) => l.includes(d))));
    if (hit.length && !confirm(t.sureGuard.replace('{n}', hit.join(', ')).replace('{to}', called(to)))) throw null;
  }
  const desire = (to, set, more) => { sure(to, Object.keys(set)); return inPlace('desired', { to, set, ...more }); };
  const command = (to, name, args) => { sure(to, [name]); return inPlace('commands', { to, name, args: args.trim() ? read(args) : null }); };
  /** One device, a group, or all: chosen in the same way everywhere. start '': nobody yet, so that nothing is moved by a
   *  button pressed too soon. */
  function whom(label, start = 'all', changed = () => {}) {
    const tags = tagsHere(), kind = select([...(start === '' ? [['', '\u2014']] : []), ['all', t.all], ...(tags.length ? [['group', t.group]] : []), ...(model.devices.length ? [['device', t.device]] : [])], Array.isArray(start) ? 'group' : ['', 'all'].includes(start) ? start : 'device');
    const one = select(model.devices.map((d) => [d.id, d.name]), start && start !== 'all' && !Array.isArray(start) ? start : undefined, { ariaLabel: t.device });
    const count = el('span', { className: 'soft' }), chips = tags.map((x) => el('button', { type: 'button', className: 'chip', textContent: x, ariaPressed: String(Array.isArray(start) && start.includes(x)), onclick: (e) => { const b = e.currentTarget; b.ariaPressed = String(b.ariaPressed !== 'true'); update(); } }));
    const groups = el('span', { className: 'chips' }, chips), value = () => (['', 'all'].includes(kind.value) ? kind.value : kind.value === 'device' ? one.value : chips.filter((c) => c.ariaPressed === 'true').map((c) => c.textContent));
    const update = () => { const v = value(); one.hidden = kind.value !== 'device'; groups.hidden = kind.value !== 'group'; count.textContent = v.length ? members(v).length + ' ' + t.howMany : ''; changed(v); };
    kind.onchange = one.onchange = update; update();
    return { box: el('div', { className: 'row whom' }, field(label, kind), one, groups, count), value: () => { const v = value(); if (!v.length) throw new Error(t.blank + label); return v; } };
  }

  // ---- a graph: values over time, one line for each device (screen/graph.js) ----
  const graph = (got, from, to) => GRAPH({ el, note, when, number, lang, t, lines: got.names ? [...got.names.keys()] : model.devices.map((d) => d.id), label: (src) => got.names?.get(src) ?? nameOf(src) }, got, from, to);
  const spanOf = (days) => ({ to: Math.floor(now()), from: Math.floor(now() - days * 86400) });
  async function points(set, name, days, before = 0) { const { from, to } = spanOf(days), s = before * 86400; return { set, name, days, label: name, ...(await inPlace(`datasets/${set}/points?name=${name}&from=${from - s}&to=${to - s}`)) }; }
  /** Several of these as one graph. each: [what was read, what tells its lines apart, its name, how many days ago]. */
  function over(each) {
    const [first] = each[0], names = new Map(), key = (k, src) => k + ' ' + src, all = { name: first.name, label: first.name, names, ...(first.hours ? { hours: [] } : { points: [] }) };
    for (const [got, k, name, before = 0] of each) {
      const shift = before * 86400, srcs = [...new Set(got.points ? got.points.map((p) => p[2]) : got.hours.map((h) => h.src))];
      for (const src of srcs) names.set(key(k, src), srcs.length > 1 ? name + ' \u00b7 ' + nameOf(src) : name);
      if (got.points) for (const [t_, v, src] of got.points) all.points?.push([t_ + shift, v, key(k, src)]); else for (const h of got.hours) all.hours?.push({ ...h, t: h.t + shift, src: key(k, h.src) });
    }
    return all;
  }

  // ---- the shapes that Workflows often have ----
  // A few blanks, and out comes the same JSON that anyone could write by hand.
  const RECIPES = {
    rSilent: { blanks: ['bWho', 'bText', 'bPhones', 'bLater'], text: t.tSilent, make: (v) => ({ when: { of: v.bWho, silent: true }, steps: [telling(v)], after: [{ notify: { text: t.tSilentAfter } }] }) },
    rLine: { blanks: ['bWho', 'bPoint', 'bDir', 'bLine', 'bFor', 'bText', 'bPhones', 'bLater'], text: t.tLine, make: (v) => ({ when: { of: v.bWho, point: v.bPoint, [v.bDir]: v.bLine, ...lasting(v) }, steps: [telling(v)], after: [{ notify: { text: t.tLineAfter } }] }) },
    rStayed: { blanks: ['bWho', 'bState', 'bIs', 'bFor', 'bText', 'bPhones', 'bLater'], text: t.tStayed, minutes: 10, make: (v) => ({ when: { of: v.bWho, state: v.bState, is: v.bIs, for: v.bFor + 'm' }, steps: [telling(v)], after: [{ notify: { text: t.tStayedAfter } }] }) },
    rWhile: { blanks: ['bWho', 'bPoint', 'bDir', 'bLine', 'bFor', 'bTo', 'bKey', 'bVal', 'bAfter'], make: (v) => ({ when: { of: v.bWho, point: v.bPoint, [v.bDir]: v.bLine, ...lasting(v) }, steps: [{ desired: { to: v.bTo, set: { [v.bKey]: v.bVal } } }], after: [{ desired: { to: v.bTo, set: { [v.bKey]: v.bAfter } } }] }) },
    rPress: { blanks: ['bWho', 'bEvent', 'bTo', 'bKey', 'bVal'], make: (v) => ({ when: { of: v.bWho, event: v.bEvent }, steps: [{ desired: { to: v.bTo, set: { [v.bKey]: v.bVal } } }] }) },
    // One device, so that it is known how it is now. Somebody pressed the button: it need not give way to a person.
    rToggle: { blanks: ['bWho', 'bEvent', 'bOne', 'bKey', 'bVal', 'bAfter'], fill: { bEvent: 'press', bVal: 'on', bAfter: 'off' }, make: (v) => { const so = (x) => [{ desired: { to: v.bOne, set: { [v.bKey]: x } } }]; return { when: { of: v.bWho, event: v.bEvent, person: true }, steps: [{ branch: { if: { of: v.bOne, state: v.bKey, is: v.bVal }, then: so(v.bAfter), else: so(v.bVal) } }] }; } },
    rDaily: { blanks: ['bClock', 'bTo', 'bKey', 'bVal'], make: (v) => ({ when: { at: v.bClock }, steps: [{ desired: { to: v.bTo, set: { [v.bKey]: v.bVal } } }] }) },
    rRemote: { blanks: ['bClock', 'bTo', 'bCmd', 'bArg'], make: (v) => ({ when: { at: v.bClock }, steps: [{ command: { to: v.bTo, name: v.bCmd, ...(v.bArg === '' ? {} : { args: v.bArg }) } }] }) },
    rHook: { blanks: ['bText'], text: '{{data.text}}', make: (v) => ({ when: { hook: true }, steps: [{ notify: { text: v.bText } }] }) },
    rPhone: { blanks: ['bPlace', 'bMove', 'bTo', 'bKey', 'bVal'], make: (v) => ({ when: { hook: 'automation', place: v.bPlace, event: v.bMove }, steps: [{ desired: { to: v.bTo, set: { [v.bKey]: v.bVal } } }] }) },
    // Trials: people are asked first; a day is summed up, and reckoned with.
    rAsk: { blanks: ['bWho', 'bPoint', 'bDir', 'bLine', 'bFor', 'bText', 'bLimit', 'bPhones', 'bTo', 'bKey', 'bVal'], text: t.tAsk, make: (v) => ({ when: { of: v.bWho, point: v.bPoint, [v.bDir]: v.bLine, ...lasting(v) }, steps: [{ ask: { text: v.bText, limit: v.bLimit + 'm', as: 'ok', ...only(v) } }, { check: { answer: 'ok', is: true } }, { desired: { to: v.bTo, set: { [v.bKey]: v.bVal } } }] }) },
    rSum: { blanks: ['bClock', 'bWho', 'bPoint', 'bHow', 'bSum', 'bText', 'bPhones'], text: '{{answer.r}}', make: (v) => ({ when: { at: v.bClock }, steps: [{ read: { of: v.bWho, point: v.bPoint, over: '1d', how: v.bHow, as: 'n' } }, ...(v.bSum === 'n' ? [] : [{ calc: { as: 'r', is: v.bSum.replace(/\bn\b/g, 'answer.n') } }]), { notify: { text: v.bSum === 'n' ? v.bText.replaceAll('{{answer.r}}', '{{answer.n}}') : v.bText, ...only(v) } }] }) },
  };
  const only = (v) => (v.bPhones ? { to: [v.bPhones] } : {}), telling = (v) => ({ notify: { text: v.bText, ...only(v), ...(v.bLater ? { later: v.bLater } : {}) } });
  const lasting = (v) => ({ ...(v.bFor > 0 ? { for: v.bFor + 'm' } : {}), calm: '5m' });
  /** The blanks of one shape. Returns what to show, and what to make of it. */
  function blanks(kind) {
    const r = RECIPES[kind], fields = {}, add = (b, node, value) => { fields[b] = value; return node; };
    const boxes = r.blanks.map((b) => {
      if (b === 'bWho' || b === 'bTo') { const w = whom(t[b], b === 'bTo' ? '' : 'all'); return add(b, w.box, w.value); }
      if (b === 'bDir' || b === 'bMove') { const s = select((b === 'bDir' ? [['above', t.above], ['below', t.below]] : [['arrived', t.arrived], ['left', t.leftIt]])); return add(b, field(t[b], s), () => s.value); }
      if (b === 'bHow') { const s = select([['sum', t.howSum], ['mean', t.howMean], ['max', t.howMax], ['min', t.howMin], ['rise', t.howRise], ['last', t.howLast]]); return add(b, field(t[b], s), () => s.value); }
      if (b === 'bOne') { const s = select([['', '\u2014'], ...model.devices.map((d) => [d.id, d.name])]); return add(b, field(t[b], s), () => { if (!s.value) throw new Error(t.blank + t[b]); return s.value; }); }
      if (b === 'bPhones') { const s = select([['', t.phonesAll], ['owner', t.phonesOwner], ...(model.people ?? []).map((x) => [x.id, x.name])]); return add(b, field(t[b], s), () => s.value); }
      const kindOf = { bLine: 'number', bFor: 'number', bLimit: 'number', bClock: 'time', bLater: 'time' }[b] ?? 'text', i = input({ type: kindOf, value: b === 'bText' ? r.text : b === 'bFor' ? r.minutes ?? 0 : b === 'bLimit' ? 30 : b === 'bSum' ? 'n' : r.fill?.[b] ?? '' });
      i.dataset.was = i.value;
      if (kindOf === 'number') { i.step = b === 'bLine' ? 'any' : '1'; if (b === 'bFor') i.min = 0; if (b === 'bLimit') i.min = 1; }
      const list = { bPoint: 'names', bState: 'keys', bKey: 'keys' }[b]; if (list) i.setAttribute('list', list);
      return add(b, field(t[b], i), () => { if (b === 'bArg') return read(i.value); if (b === 'bLater') return i.value; const v = need(i, t[b]); return kindOf === 'number' ? Number(v) : ['bIs', 'bVal', 'bAfter'].includes(b) ? read(v) : v; });
    });
    const plain = boxes.filter((x) => x.tagName === 'LABEL'), wide = boxes.filter((x) => x.tagName !== 'LABEL');
    return { box: [wide.length ? wide[0] : null, el('div', { className: 'row' }, plain), wide.slice(1)], make: () => ({ name: t[kind], ...r.make(Object.fromEntries(r.blanks.map((b) => [b, fields[b]()]))) }) };
  }
  const lists = () => [known('names', (model.datasets ?? []).flatMap((s) => Object.keys(s.names))), known('keys', model.devices.flatMap((d) => [...Object.keys(d.state ?? {}), ...Object.keys(d.desired)]))];
  /** What starts it, in few words. */
  function trigger(w) {
    const who = w.of !== undefined ? called(w.of) : w.in ? model.datasets?.find((s) => s.id === w.in)?.name ?? w.in : '', test = w.above !== undefined ? ' > ' + w.above : w.below !== undefined ? ' < ' + w.below : w.is !== undefined ? ' = ' + show(w.is) : w.not !== undefined ? ' \u2260 ' + show(w.not) : '';
    return [who, w.hand && t.byHand, w.point ? w.point + (w.over ? ' (' + (w.how ?? 'mean') + ' ' + w.over + ')' : '') + test : w.state ? w.state + test : w.silent ? t.silent : w.event && !w.hook ? w.event : '', w.for, w.at && [w.at, w.before && '\u2212' + w.before, w.after && '+' + w.after, ...(w.days ?? [])].filter(Boolean).join(' '), w.every, w.hook && [w.hook === true ? 'POST' : w.hook, w.place, w.event && (w.event === 'left' ? t.leftIt : t.arrived)].filter(Boolean).join(' ')].filter(Boolean).join(' \u00b7 ');
  }

  // ---- the tabs ----
  const stateOf = (d) => (d.waiting ? ['', t.waiting] : !d.seen ? ['', t.unheard] : d.online ? ['talking', t.talking] : ['silent', t.silent]);
  const dot = (d) => el('span', { className: 'dot ' + stateOf(d)[0], title: stateOf(d)[1], role: 'img', ariaLabel: stateOf(d)[1] });
  const inShort = (o) => Object.entries(o ?? {}).slice(0, 4).map(([k, v]) => k + ': ' + show(v)).join(' \u00b7 ');
  function addDevice() {
    const name = input({ maxLength: 60 }), tags = input(), via = select([['', t.viaNone], ...model.devices.filter((d) => !d.via).map((d) => [d.id, d.name])]);
    return [row(field(t.name, name), field(t.tags, tags), model.devices.length > 0 && field(t.via, via)), row(button(t.addDevice, async () => {
      const made = await inPlace('devices', { name: need(name, t.name), tags: tagsOf(tags.value), ...(via.value ? { via: via.value } : {}) });
      if (made.key) once(t.keyOnce, [front.replace(/^http/, 'ws') + '/' + made.key, front + '/' + made.key, front + '/' + made.key + '/screen'], t.keyTwo);
    }, { className: 'main' }))];
  }
  const OPPOSITE = new Map([['on', 'off'], ['off', 'on'], [true, false], [false, true], ['open', 'closed'], ['closed', 'open']]);

  /** What an AI asks for, in one line: the facts, next to its own words. */
  const asking = ({ path, body: b, was }) => {
    const [top, id, what] = path.split('/'), named = (l, key = 'name') => l?.find((x) => x.id === id)?.[key] ?? id;
    if (path === 'desired') return `${t.want}: ${called(b.to)} \u2192 ${Object.entries(b.set).map(([k, v]) => `${k}: ${show(v)}`).join(', ')}`;
    if (path === 'commands') return `${t.commands}: ${called(b.to)} \u2192 ${b.name}${b.args === undefined ? '' : ' ' + show(b.args)}`;
    if (top === 'flows') return `${t.askFlow}: ${b.name ?? was?.name ?? id}${what ? ` \u2192 ${b.on ? t.on : t.off}` : id ? ` (${t.askChange})` : ` (${t.askAdd})`}`;
    return `${{ devices: t.askDevice, boards: t.tabBoards, datasets: t.tabValues }[top]}: ${top === 'devices' ? named(model.devices) : top === 'datasets' ? named(model.datasets) : b.name ?? id} \u2192 ${show(b)}`;
  };

  const TABS = {
    async home() {
      await load('devices', 'datasets', 'notices', 'desired', 'guards', 'asks', 'files', 'asked', 'flows');
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone, info = await inPlace('');
      return () => {
        if (!model.devices.length) return [can('edit') ? section(t.welcome, note(t.welcomeNote), addDevice()) : note(t.noDevices)];
        return [
          can('edit') && info.zone === 'UTC' && zone !== 'UTC' && section(null, note(t.zoneHint), row(button(t.setZone + zone, () => inPlace('settings', { zone })))),
          part(() => { const l = model.asks.filter((x) => x.state === 'open'); return l.length ? section(t.asks, note(t.asksNote), l.map((x) => [
            el('p', null, el('b', { textContent: x.name ?? '\u2014' }), ': ' + x.why + ' ', el('span', { className: 'soft' }, time(x.at))), el('p', null, asking(x)),
            el('details', { open: x.path.startsWith('flows') }, el('summary', { textContent: t.askWhat }), x.was && [text(t.askWas), el('pre', { textContent: JSON.stringify(x.was, null, 2) }), text(t.askNew)], el('pre', { textContent: JSON.stringify(x.body, null, 2) })),
            can('edit') && row(button(t.yes, () => inPlace(`asks/${x.id}/yes`, {})), button(t.no, () => inPlace(`asks/${x.id}/no`, {})))])) : null; }),
          // A trial: what a Workflow asks (the Step "ask"). Whoever may use this place answers; the page of everyone else here loses the question at once.
          part(() => (model.asked.length ? section(t.asked, model.asked.map((x) => [
            el('p', null, el('b', { textContent: x.text }), ' ', el('span', { className: 'soft', textContent: x.name })),
            el('p', { className: 'soft', textContent: t.askedUntil + when(x.until) + (x.needs > 1 ? ' \u00b7 ' + t.askedSaid + x.said.length + ' / ' + x.needs : '') }),
            can('use') && row(button(t.yes, () => inPlace(`flows/${x.flow}/answer`, { run: x.run, yes: true })), button(t.no, () => inPlace(`flows/${x.flow}/answer`, { run: x.run, yes: false })))])) : null)),
          part(() => { const out = model.devices.filter((d) => d.seen && !d.online && !d.waiting); return out.length ? el('section', { className: 'alert' }, el('h2', { textContent: t.silentNow }), table(out.map((d) => [link(d.name, at.ns, 'devices', d.id), cell('end soft', t.since, ' ', time(d.seen))]))) : section(null, text('\u2713 ' + t.allFine, 'good')); }),
          part(() => { const cards = model.datasets.flatMap((s) => Object.entries(s.names).filter(([, l]) => l).map(([n, l]) => el('a', { href: hash(at.ns, 'values', s.id, n) }, el('span', { className: 'soft', textContent: s.name + ' \u00b7 ' + (s.shown?.[n]?.label ?? n) }), el('div', null, el('b', { textContent: number(l.v) }), s.shown?.[n]?.unit ? ' ' + s.shown[n].unit : null), el('span', { className: 'soft' }, time(l.t))))); return cards.length ? section(t.latest, el('div', { className: 'cards' }, cards.slice(0, 60))) : null; }),
          can('use') && part(() => { const l = model.flows.filter((f) => f.enabled && f.when.hand); return l.length ? section(t.byHandNow, row(l.map((f) => button(f.name, () => inPlace(`flows/${f.id}/start`, {}))))) : null; }), // a trial
          can('use') && part(() => { const l = model.desired.filter((s) => OPPOSITE.has(s.value)).reverse(); return l.length ? section(t.quick, table(l.slice(0, 12).map((s) => [called(s.to), s.key + ': ' + show(s.value), cell('end', button(t.makeIt + show(OPPOSITE.get(s.value)), () => desire(s.to, { [s.key]: OPPOSITE.get(s.value) }), { className: 'small' }))]))) : null; }),
          part(() => (model.notices.length ? section(t.toldLately, table(model.notices.slice(0, 5).map((n) => [notice(n), cell('end soft', time(n.at))])), row(link(t.older, at.ns, 'log'))) : null)),
        ];
      };
    },

    async devices(id) {
      if (id) return device(id);
      await load('devices', ...(can('edit') ? ['joining'] : []));
      let only = null;
      return () => [
        section(t.tabDevices, part(() => [
          tagsHere().length > 0 && el('div', { className: 'chips' }, [null, ...tagsHere()].map((x) => el('button', { type: 'button', className: 'chip' + (only === x ? ' here' : ''), textContent: x ?? t.all, onclick: () => { only = x; document.activeElement?.blur(); refresh(); } }))),
          table(model.devices.filter((d) => only === null || d.tags.includes(only)).map((d) => [
            [dot(d), link(d.name, at.ns, 'devices', d.id), d.waiting && [' ', chip(t.waiting), can('edit') && button(t.approve, () => inPlace(`devices/${d.id}/approve`, {}), { className: 'small' })]],
            d.tags.map(chip), cell('long', inShort(d.state)), cell('end soft', time(d.seen))]), t.noDevices)])),
        can('edit') && section(t.addDevice, addDevice()),
        can('edit') && section(null, fold(t.joinMany, joining())),
        lists(),
      ];
    },

    async values(id, name, days, ...more) {
      await load('datasets', 'devices');
      if (id === 'over' && more.length) return compared(name, Number(days) || 1, more);
      if (id) return dataset(id, name, Number(days) || 1, Number(more[0]) || 0);
      return () => {
        const title = input({ maxLength: 60 });
        return [section(t.tabValues, part(() => table(model.datasets.map((s) => [link(s.name, at.ns, 'values', s.id), Object.entries(s.names).filter(([, l]) => l).map(([n, l]) => el('span', { className: 'chip' }, (s.shown?.[n]?.label ?? n) + ' ', el('b', { textContent: number(l.v) }), s.shown?.[n]?.unit ? ' ' + s.shown[n].unit : null)), cell('long', s.from.map(nameOf).join(', ')), cell('end soft', time(Math.max(0, ...Object.values(s.names).map((l) => l?.t ?? 0))))]), t.noValues))),
          overlaying(),
          can('edit') && section(t.addSet, note(t.setNote), row(field(t.name, title), button(t.add, () => inPlace('datasets', { name: need(title, t.name) }))))];
      };
    },

    async act() {
      await load('devices', 'desired', 'flows', 'guards', 'files', 'rollouts');
      const commands = (await inPlace('commands')).commands;
      return () => {
        const key = input(), value = input(), [keepBox, keep] = tick(t.keep), name = input(), args = input();
        key.setAttribute('list', 'keys');
        let to = '', shared = null; const both = part(() => (shared && to.length ? operate({ id: to, controls: shared, desired: {} }) : null));
        const common = async () => { if (!to.length) { shared = null; both.again(); return; } const asked = to; const r = await inPlace('controls/of?to=' + encodeURIComponent(JSON.stringify(to))); if (asked === to) { shared = r.controls; both.again(); } };
        const sync = part(() => progress(to || 'all')), who = whom(t.who, '', (v) => { to = v; sync.again(); common(); }); common();
        return [
          section(t.tabAct, who.box, sync),
          both, // a trial: what all of them can be operated with
          can('use') && section(t.lasting, note(t.lastingNote), row(field(t.key, key), field(t.value, value)), row(keepBox), note(t.keepNote), row(button(t.set, async () => told(await desire(who.value(), { [need(key, t.key)]: read(need(value, t.value)) }, keep.checked ? { keep: true } : {})), { className: 'main' }))),
          can('use') && section(t.oneTime, note(t.oneTimeNote), row(field(t.cname, name), field(t.args, args)), row(button(t.send, async () => told(await command(who.value(), need(name, t.cname), args.value)), { className: 'main' })),
            table(commands.slice(0, 10).map((c) => [c.name + (c.args === null ? '' : ' ' + show(c.args)), called(c.to), cell('soft', `${c.done} ${t.of} ${c.of} ${t.cdone}`), cell('end soft', time(c.created))]))),
          can('use') && (can('edit') || model.files.length > 0) && filing(who),
          section(t.said, note(t.saidNote), table([...model.desired].reverse().map((s) => [called(s.to), s.key + ': ' + show(s.value), cell('soft', saidBy(s.by), ' \u00b7 ', time(s.at)), cell('end', can('use') && button(t.unsay, () => { sure(s.to, [s.key]); return inPlace('desired/unsay', { to: s.to, key: s.key }); }, { className: 'small' }))]))),
          (can('owner') || model.guards.length > 0) && guarding(),
          lists(),
        ];
      };
    },

    async flows(id) {
      await load('devices', 'datasets', 'flows');
      model.people = !me.guest ? (await api('people')).people.filter((x) => at.ns in x.reach) : [];
      if (id) return workflow(id);
      return () => {
        const kind = select(Object.keys(RECIPES).map((k) => [k, t[k]])), form = el('div'), past = el('div'), draft = el('textarea', { rows: 10, value: '' }), written = fold(t.json, draft, row(button(t.save, async () => { const made = await inPlace('flows', JSON.parse(draft.value)); go(at.ns, 'flows', made.id); })));
        let now_; const change = () => { now_ = blanks(kind.value); form.replaceChildren(...flat([now_.box])); past.replaceChildren(); }; kind.onchange = change; change();
        return [
          section(t.tabFlows, part(() => table(model.flows.map((f) => [link(f.name, at.ns, 'flows', f.id), cell('long', trigger(f.when)), cell('end', f.enabled ? chip(t.on) : el('span', { className: 'soft', textContent: t.off }))]), t.noFlows))),
          can('edit') && section(t.recipes, note(t.recipeNote), field(t.shape, kind), form, row(button(t.make, async () => { const made = await inPlace('flows', now_.make()); go(at.ns, 'flows', made.id); }, { className: 'main' }),
            el('button', { type: 'button', textContent: t.tryPast, onclick: quiet(async () => past.replaceChildren(...flat([would(await inPlace('flows/try', now_.make()))]))) }),
            el('button', { type: 'button', textContent: t.asJson, onclick: quiet(async () => { draft.value = JSON.stringify(now_.make(), null, 1); written.open = true; draft.focus(); }) })), past, written),
          lists(),
        ];
      };
    },

    async boards() {
      await load('devices', 'datasets', 'boards');
      return () => {
        const name = input({ maxLength: 60 }), point = input(), how = select([['high', t.high], ['low', t.low], ['name', t.byName], ['total', t.total]]); point.setAttribute('list', 'names');
        const of = whom(t.bWho), to = whom(t.onWhom, '');
        return [
          part(() => (model.boards.length ? model.boards.map((b) => section(b.board.name, table((b.rows ?? []).map(([n, v]) => [n, cell('end', el('b', { textContent: number(v) }))])), note(t.onWhom + ': ' + called(b.board.to)), can('edit') && row(danger(t.remove, t.sureOne, () => inPlace(`boards/${b.id}/remove`, {}), { className: 'small' })))) : section(null, note(t.noBoards)))),
          can('edit') && section(t.addBoard, note(t.boardNote), row(field(t.name, name), field(t.bPoint, point), field(t.order, how)), of.box, to.box, row(button(t.show, () => inPlace('boards', { name: need(name, t.name), point: need(point, t.bPoint), of: of.value(), to: to.value(), ...(how.value === 'total' ? { total: true } : { order: how.value }) }), { className: 'main' }))),
          lists(),
        ];
      };
    },

    async log() {
      await load('devices', 'notices', 'events');
      const tell_ = await pushing();
      return () => {
        let more = [...model.events];
        const l = part(() => table(more.map((e) => [cell('soft', time(e.at)), e.name ?? '', happened(e), cell('long', e.data === undefined ? '' : show(e.data))]), t.none));
        return [section(t.notices, tell_(), part(() => table(model.notices.slice(0, 50).map((n) => [cell('soft', time(n.at)), notice(n), cell('soft', say(n.name)), cell('end soft', Array.isArray(n.pushed) && n.pushed.length && !n.pushed.some((p) => p.status === 201 || p.status === 200) ? t.notSent : '')]), t.noNotices))),
          section(t.events, l, row(el('button', { type: 'button', textContent: t.older, onclick: quiet(async () => { const next = (await inPlace('events?before=' + more.at(-1)?.id)).events; more = [...more, ...next]; l.again(); }) })))];
      };
    },

    async place() {
      const info = await inPlace(''), moments = can('owner') ? (await inPlace('moments')).moments : []; await load(...(can('owner') ? ['apps'] : []));
      return () => {
        const name = input({ maxLength: 60, value: at.name }), zone = input({ value: info.zone }); zone.setAttribute('list', 'zones');
        const north = input({ type: 'number', step: 'any', min: -90, max: 90, value: info.where?.[0] ?? '' }), east = input({ type: 'number', step: 'any', min: -180, max: 180, value: info.where?.[1] ?? '' }); // a trial: where the place lies, for sunrise and sunset
        const why = input({ maxLength: 60 }), appName = input({ maxLength: 60 }), level = select([['see', t.see], ['use', t.use]]), perDay = input({ type: 'number', min: 1, max: 50000, value: 1000 }), [aiBox, forAi] = tick(t.forAi);
        return [
          can('edit') && section(t.settings, can('owner') && row(field(t.name, name), button(t.rename, () => inPlace('', { name: need(name, t.name) }))), row(field(t.zone, zone), button(t.save, () => inPlace('settings', { zone: need(zone, t.zone) }))), row(field(t.north, north), field(t.east, east), button(t.saveWhere, () => inPlace('settings', { where: [Number(need(north, t.north)), Number(need(east, t.east))] }))), note(t.whereNote), el('datalist', { id: 'zones' }, Intl.supportedValuesOf('timeZone').map((value) => el('option', { value })))),
          can('owner') && section(t.apps, note(t.appsNote), table(model.apps.map((a) => [a.ai ? `${a.name} (AI)` : a.name, cell('soft', t[a.can]), cell('soft', `${t.today} ${a.usedToday} / ${a.perDay}`), cell('end', danger(t.remove, t.sureOne, () => inPlace(`apps/${a.id}/remove`, {}), { className: 'small' }))])),
            row(field(t.name, appName), field(t.level, level), field(t.perDay, perDay)), row(aiBox), note(t.forAiNote), row(button(t.add, async () => { const made = await inPlace('apps', { name: need(appName, t.name), can: level.value, perDay: Number(perDay.value), ai: forAi.checked }); once(forAi.checked ? t.aiOnce : t.appOnce, [front + '/' + made.key + (forAi.checked ? '/mcp' : '/devices')]); }))),
          can('owner') && section(t.moments, note(t.momentsNote), table(moments.map((m) => [m.undo ? t.momentUndo : m.auto ? t.momentAuto.split('|')[['devices', 'datasets', 'flows', 'values'].indexOf(m.auto)] : m.why, cell('soft', when(m.time)), cell('end', danger(t.putBack, t.surePutBack, () => inPlace('back', { moment: m.moment }), { className: 'small' }))])), row(field(t.momentWhy, why), button(t.keepMoment, () => inPlace('moments', { why: need(why, t.momentWhy) })))), // a trial
          can('owner') && section(t.data, row(el('a', { className: 'button', href: `api/namespaces/${at.ns}/export`, textContent: t.takeOut })), note(t.takeOutNote), at.ns !== 'main' && row(danger(t.removePlace, t.sure, async () => { await inPlace('remove', {}); go(); }))),
        ];
      };
    },

    async all() {
      const tell_ = await pushing(), mine = () => section(t.keys, table(me.passkeys.map((k) => [t.made + ' ' + whenMs(k.created), cell('soft', t.used + ' ' + whenMs(k.used)), cell('end', me.passkeys.length > 1 && danger(t.remove, t.sureOne, () => api('passkey/remove', { id: k.id }), { className: 'small' }))])), me.passkeys.length < 2 && note(t.oneKey), row(button(t.addKey, () => addPasskey()), button(t.out, () => api('signout', {}))));
      if (me.guest) return () => [section(t.notices, tell_()), mine()];
      const [people, kept, up, b, way] = await Promise.all([api('people'), api('secrets'), api('updates').catch((e) => ({ known: false, why: e.message })), api('budget'), me.made ? api('accounts') : null]);
      // A trial (made.js): the way in, where the product made its own keys. One address for everyone; signing in for nobody or for everyone; managers and viewers.
      const wayIn = () => {
        const who = input({ maxLength: 60 }), role = select([['manager', t.manager], ['viewer', t.viewer]]), mineName = input({ maxLength: 60 }), sent = (r) => once(t.inviteOnce, [base + '#invite=' + r.code]);
        return section(t.wayIn, way.open
          ? [note(t.wayOpen), row(field(t.yourName, mineName), button(t.wayOn, () => addPasskey(undefined, need(mineName, t.yourName))))]
          : [note(t.wayOnNote), table([
            ...way.managers.map((k) => [k.name ?? '\u2014', cell('soft', t.manager), cell('soft', t.lastIn + ' ' + whenMs(k.used)), cell('end', way.managers.length > 1 && danger(t.remove, t.sureOne, () => api('passkey/remove', { id: k.id }), { className: 'small' }))]),
            ...way.waiting.map((w) => [w.name, cell('soft', t.manager), cell('soft', t.notYet), cell('end')]),
            ...way.viewers.map((v) => [v.name, cell('soft', t.viewer), cell('soft', v.passkeys ? t.lastIn + ' ' + whenMs(v.used) : t.notYet), cell('end', button(t.reinvite, async () => sent(await api('accounts/invite', { id: v.id })), { className: 'small' }), danger(t.remove, t.sureOne, () => api('accounts/remove', { id: v.id }), { className: 'small' }))])]),
          row(field(t.name, who), field(t.role, role), button(t.add, async () => sent(await api('accounts', { name: need(who, t.name), role: role.value })))),
          row(button(t.out, () => api('signout', {})), danger(t.wayOff, t.sureWayOff, () => api('auth/off', {})))],
        note(t.newDoorNote), row(danger(t.newDoor, t.sureNewDoor, async () => { const r = await api('door', {}); location.replace(new URL('../' + r.door + '/', base).href + '#/all'); })), note(t.lostMade));
      };
      return () => {
        const places = me.namespaces, space = input({ maxLength: 60 }), person = input({ maxLength: 60 }), which = input({ maxLength: 40, value: sideBySide?.name ?? '' }), near = select(t.nearList.split('|').map((x) => x.split('='))), LEVELS = [['', t.noReach], ['see', t.see], ['use', t.use], ['edit', t.edit]];
        const reach = places.map((n) => select(LEVELS, n.id === places[0].id ? 'use' : '')), invited = (r) => once(t.inviteOnce, [base + '#invite=' + r.code]);
        const host = input({ placeholder: 'api.example.com' }), secret = input({ maxLength: 40 }), secretValue = input({ type: 'password', autocomplete: 'new-password' });
        const file = el('input', { type: 'file', hidden: true, onchange: act(() => api('import', file.files[0])) });
        return [
          section(t.spaces, table(places.map((n) => [link(n.name, n.id), cell('end', link(t.settings, n.id, 'place'))])), row(field(t.name, space), field(t.near, near), button(t.addSpace, async () => { const made = await api('namespaces', { name: need(space, t.name), zone: Intl.DateTimeFormat().resolvedOptions().timeZone, ...(near.value === 'eu-only' ? { within: 'eu' } : near.value ? { near: near.value } : {}) }); go(made.id); }))),
          places.length > 1 && section(t.across, note(t.acrossNote), row(field(t.bPoint, which), button(t.acrossGo, async () => { const name = need(which, t.bPoint); sideBySide = { name, places: (await api('across?name=' + encodeURIComponent(name) + '&hours=24')).places }; })),
            sideBySide && table([t.acrossHead.split('|').map((h) => el('b', { textContent: h })), ...sideBySide.places.map((x) => [link(x.name, x.id), ...(x.n ? [x.sum, x.mean, x.lo, x.hi, x.n].map((v) => cell('end', number(v))) : [cell('soft', x.error ?? t.acrossNone)])])])),
          me.made ? wayIn() : section(t.people, note(t.peopleNote), people.people.length ? people.people.map((p) => el('div', { className: 'person' }, row(el('strong', { textContent: p.name }), el('span', { className: 'soft', textContent: p.passkeys ? t.keys + ' ' + p.passkeys : t.notYet })),
            row(places.map((n) => field(n.name, select(LEVELS, p.reach[n.id] ?? '', { ariaLabel: p.name + ' \u00b7 ' + n.name, onchange: (e) => { const { [n.id]: _, ...rest } = p.reach, v = e.currentTarget.value; act(() => api('people/' + p.id, { reach: v ? { ...rest, [n.id]: v } : rest }))(e); } })))),
            (() => { const day = input({ type: 'date', value: p.until ? new Date(p.until * 1000 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10) : '' }); return row(field(t.untilDay, day), button(t.save, () => api('people/' + p.id, { until: day.value ? Math.floor(new Date(day.value + 'T23:59:59').getTime() / 1000) : null }), { className: 'small' }), p.ended && chip(t.ended)); })(), // a trial: let in until a day
            row(button(t.reinvite, async () => invited(await api(`people/${p.id}/invite`, {})), { className: 'small' }), danger(t.remove, t.sureOne, () => api(`people/${p.id}/remove`, {}), { className: 'small' })))) : note(t.noPeople),
            fold(t.addPerson, row(field(t.name, person)), row(places.map((n, i) => field(n.name, reach[i]))), row(button(t.addPerson, async () => invited(await api('people', { name: need(person, t.name), reach: Object.fromEntries(places.map((n, i) => [n.id, reach[i].value]).filter(([, v]) => v)) })), { className: 'main' })))),
          section(t.notices, tell_()),
          section(t.outside, note(t.outsideNote), table(kept.hosts.map((h) => [h.host, cell('end', button(t.remove, () => api('hosts/remove', { host: h.host }), { className: 'small' }))])), row(field(t.host, host), button(t.allowHost, () => api('hosts', { host: need(host, t.host) }))),
            table(kept.secrets.map((x) => [x.name, cell('soft', whenMs(x.created)), cell('end', danger(t.remove, t.sureOne, () => api('secrets/remove', { name: x.name }), { className: 'small' }))])), row(field(t.secretName, secret), field(t.secretValue, secretValue), button(t.keepSecret, () => api('secrets', { name: need(secret, t.secretName), value: need(secretValue, t.secretValue) })))),
          section(t.updates, text(t.version + ' ' + me.version), !up.known ? note(t.unknown + say(up.why)) : !up.waiting.length ? note(t.upToDate) : note(t.newerOut.replace('{v}', up.waiting.at(-1).version))),
          section(t.budget, table([['', ...[t.usedToday, t.usedYesterday, t.estimate].map((w) => cell('end soft', w))], ...['workerRequests', 'objectRequests', 'rowsWritten', 'rowsRead'].map((k) => [k, b.free[k] ?? b.freeRead]).map(([k, free]) => [el('td', null, t[k], el('div', { className: 'soft', textContent: '/ ' + free.toLocaleString(lang) })), ...[b.used.today, b.used.yesterday, b.total].map((u) => (u && u[k] !== undefined ? cell('end', Math.round(u[k] / free * 1000) / 10 + '%', el('div', { className: 'soft', textContent: u[k].toLocaleString(lang) })) : cell('end soft', '–')))])]),
            note(t.tightest.replace('{n}', t[b.tightest]) + ' ' + t.budgetNote), b.used.most.length ? note(t.usedMost.replace('{n}', b.used.most.map((m) => m.name + ' ' + m.percent + '%').join(', '))) : null),
          section(t.data, row(el('a', { className: 'button', href: 'api/export', textContent: t.exportAll })), note(t.exportNote), row(el('button', { type: 'button', textContent: t.import, onclick: () => file.click() }), file), note(t.importNote)),
          !me.made && mine(),
          section(null, fold(t.log, table(me.log.map((l) => [cell('soft', whenMs(l.at)), l.what, cell('long', l.detail ?? '')])))),
        ];
      };
    },
  };

  const saidBy = (by) => (by === 'owner' ? t.owner : by[0] === 'f' ? model.flows?.find((f) => f.id === by)?.name ?? 'Workflow' : by[0] === 'a' ? t.program : t.person);
  const told = (r) => [r.of + ' ' + t.howMany, r.changes?.length && t.changed + [...new Set(r.changes.map((c) => `${c.device} (${c.key}: ${show(c.was)})`))].slice(0, 5).join(', '), r.left?.length && t.leftAlone + ': ' + r.left.join(', ')].filter(Boolean).join(' \u00b7 ');
  /** Of those who are meant: who is as they should be? Worked out here from what is loaded, so it moves as they do. */
  function progress(to) {
    const all = Array.isArray(to) && !to.length ? [] : members(to), differs = (d) => Object.entries(d.desired).filter(([k, v]) => JSON.stringify(d.state?.[k]) !== JSON.stringify(v)), not = all.filter((d) => differs(d).length);
    if (!all.some((d) => Object.keys(d.desired).length)) return null;
    return [text(`${t.progress}: ${all.length - not.length} ${t.of} ${all.length}`, not.length ? '' : 'good'), not.length > 0 && table(not.slice(0, 20).map((d) => [[dot(d), link(d.name, at.ns, 'devices', d.id)], cell('long', differs(d).map(([k, v]) => `${k}: ${show(d.state?.[k])} \u2192 ${show(v)}`).join(' \u00b7 '))]))];
  }
  const would = (r) => (r.cannot ? note(say(r.cannot)) : [text(t.tryCount.replace('{n}', r.count)), table(r.starts.map((s) => [when(s.at), s.who ?? '', cell('soft', s.value === undefined ? '' : show(s.value)), cell('end soft', s.over ? '\u2192 ' + when(s.over) : s.who && s.over === null && s.value !== undefined ? t.tryNow : '')]), t.none)]);
  function joining() {
    // A trial (docs/research/entry-variations.ja.md): no end, coming back by itself, and devices that say only a name.
    const many = input({ type: 'number', min: 1, max: 500, value: 20 }), hours = input({ type: 'number', min: 1, max: 8760, value: 24 }), tags = input(), [askBox, ask] = tick(t.ask), [endBox, noEnd] = tick(t.joinNoEnd), [againBox, again] = tick(t.joinAgain), mode = select([['own', t.joinOwn], ['name', t.joinName]], 'own');
    const fit = () => { hours.disabled = noEnd.checked; again.disabled = mode.value === 'name'; if (again.disabled) again.checked = false; };
    noEnd.onchange = fit; mode.onchange = fit;
    return [note(t.joinNote), model.joining.map((j) => row(chip(j.mode === 'name' ? t.joinNameOpen : t.joinOpen), `${t.left} ${j.left} ${t.howMany} \u00b7 ${j.until === null ? t.joinNoEnd : `${when(j.until)} ${t.until}`}`, j.again && chip(t.joinAgainShort), j.tags.map(chip), button(t.close, () => inPlace(`joining/${j.id}/remove`, {}), { className: 'small' }))),
      row(field(t.joinHow, mode), field(t.many, many), field(t.hours, hours), field(t.tags, tags)), row(endBox), row(askBox), row(againBox), note(t.joinHowNote),
      row(button(t.joinMake, async () => { const named = mode.value === 'name', made = await inPlace('joining', { many: Number(many.value), hours: noEnd.checked ? null : Number(hours.value), ask: ask.checked, tags: tagsOf(tags.value), mode: mode.value, again: again.checked }); once(named ? t.joinNameOnce : t.joinOnce, [front + '/' + made.key + (named ? '/' + t.joinNameHere : '')]); }))];
  }

  /** A trial (place/controls.js): buttons and switches drawn from what the device says it can do, or from what people
   *  wrote for it. This screen knows nothing about the device. Whatever text comes from outside is shown as text. */
  function operate(d, here = {}) { // d: one device, or (a trial) { id: whoever is meant, controls: what all of them have, desired: {} }
    if (!d.controls?.length || !can('use')) return null;
    const out = el('p', { className: 'soft', id: 'operated' }), parts = [...new Set(d.controls.map((c) => c.part ?? ''))];
    const made = (c, value) => (c.type === 'switch' ? el('input', { type: 'checkbox', checked: value === true }) : c.type === 'select' ? select(c.options.map((o) => [String(o), String(o)]), value === undefined ? undefined : String(value)) : input(c.type === 'number' ? { type: 'number', ...(c.min === undefined ? {} : { min: c.min }), ...(c.max === undefined ? {} : { max: c.max }), ...(c.step === undefined ? {} : { step: c.step }), value: value ?? '' } : { value: value ?? '' }));
    const read1 = (c, control) => (c.type === 'switch' ? control.checked : c.type === 'number' ? Number(control.value) : c.type === 'select' ? c.options.find((o) => String(o) === control.value) : control.value);
    const sure1 = (c) => !c.confirm || confirm(t.opSure.replace('{n}', c.label ?? c.name));
    const one = (c) => {
      const label = c.label ?? c.name, mark = c.from === 'device' ? chip(t.opSaid) : null;
      if (c.kind === 'state') { const control = made(c, d.desired[c.name] ?? here.state?.[c.name]); return row(field(label, control), button(t.set, async () => { if (sure1(c)) out.textContent = told(await desire(d.id, { [c.name]: read1(c, control) })); }, { className: 'small' }), mark); }
      const inputs = (c.args ?? []).map((a) => [a, made(a)]);
      return row(inputs.map(([a, control]) => field(a.label ?? a.name, control)), button(label, async () => {
        if (!sure1(c)) return;
        const sent = await inPlace('commands', { to: d.id, name: c.name, args: inputs.length ? Object.fromEntries(inputs.map(([a, control]) => [a.name, read1(a, control)])) : null });
        out.textContent = `${label}: ${t.cwait}`;
        for (let i = 0; i < 40; i++) { // the answer is waited for: at once from a device that is connected, at its next visit from one that is not
          await new Promise((r) => setTimeout(r, 500));
          const all = (await inPlace('commands/' + sent.id)).devices, done = all.filter((x) => x.done); // one line for each device that was meant
          out.textContent = `${label}: ${done.length} ${t.of} ${all.length} ${t.cdone}` + done.map((x) => ` \u00b7 ${x.name}${x.result === null ? '' : ': ' + show(x.result)}`).join('');
          if (done.length === all.length) return;
        }
      }, { className: 'main' }), mark);
    };
    return section(t.operate, parts.map((p) => [p && el('h3', { textContent: p }), d.controls.filter((c) => (c.part ?? '') === p).map(one)]), out);
  }

  /** Files for devices: put here, and then said to someone as something they should have. */
  function filing(who) {
    const pick = select(model.files.map((f) => [f.id, f.name])), as = input(), [littleBox, little] = tick(t.little), guess = () => { const program = /\.bin$/i.test(model.files.find((f) => f.id === pick.value)?.name); as.defaultValue = as.value = program ? 'program' : 'image'; little.defaultChecked = little.checked = program; };
    const up = el('input', { type: 'file', hidden: true, onchange: act(() => { const f = up.files[0]; return inPlace('files?name=' + encodeURIComponent(f.name.slice(-60)), f); }) }), size = (n) => (n < 1000 ? n + ' B' : n < 1e6 ? Math.round(n / 1000) + ' KB' : (n / 1e6).toFixed(1) + ' MB');
    pick.onchange = guess; if (model.files.length) guess();
    return section(t.files, note(t.filesNote),
      model.files.length > 0 && [row(field(t.fWhich, pick), field(t.fAs, as), button(t.fGive, async () => told(await desire(who.value(), { [need(as, t.fAs)]: pick.value }, little.checked ? { gradually: true } : {})), { className: 'main' })), row(littleBox), note(t.littleNote),
        part(() => model.rollouts.length > 0 && table(model.rollouts.map((r) => [called(r.to), r.key + ': ' + show(r.value), `${members(r.to).filter((d) => d.state?.[r.key] === r.value).length} ${t.of} ${r.of}`, cell('soft', r.next ? t.littleNext + when(r.next) : ''), cell('end', button(t.unsay, () => inPlace(`rollouts/${r.id}/stop`, {}), { className: 'small' }))]))),
        table(model.files.map((f) => [el('span', {}, el('a', { href: `api/namespaces/${at.ns}/files/${f.id}`, textContent: f.name }), ' ', !/\.bin$/i.test(f.name) && el('button', { type: 'button', className: 'small', textContent: t.fSee, onclick: (e) => { const b = e.currentTarget, img = el('img', { className: 'seen', alt: f.name, src: `api/namespaces/${at.ns}/files/${f.id}`, onerror: () => img.replaceWith(note(t.fNoSee)) }); b.replaceWith(img); } })), cell('soft', size(f.size)), cell('long soft', f.uses.map((u) => model.flows.find((x) => x.id === u)?.name ?? called(u)).join(', ')), cell('end soft', time(f.created)),
          cell('end', can('edit') && !f.uses.length && danger(t.remove, t.sureOne, () => inPlace(`files/${f.id}/remove`, {}), { className: 'small' }))]))],
      can('edit') && row(el('button', { type: 'button', textContent: t.fPut, onclick: () => up.click() }), up));
  }

  async function device(id) {
    await load('devices', 'datasets', 'guards', 'files');
    const d = await inPlace('devices/' + id), here = model.devices.find((x) => x.id === id), sets = [...new Set([d.dataset, ...Object.values(d.routes)])];
    const graphs = await Promise.all(sets.flatMap((s) => Object.keys(model.datasets.find((x) => x.id === s)?.names ?? {}).filter((n) => (d.routes[n] ?? d.dataset) === s).map((n) => points(s, n, 1))));
    model.graphs = graphs;
    return () => {
      const key = input(), value = input(), every = input({ type: 'number', min: 1, max: 86400, value: d.every }), cname = input(), args = input(); key.setAttribute('list', 'keys');
      const name = input({ maxLength: 60, value: d.name }), tags = input({ value: d.tags.join(', ') }), silence = input({ type: 'number', min: 30, value: '' }), via = select([['', t.viaNone], ...model.devices.filter((x) => x.id !== id && !x.via).map((x) => [x.id, x.name])], d.via ?? ''), into = select(model.datasets.map((s) => [s.id, s.name]), d.dataset), stand = el('textarea', { rows: 3, value: '{"now": {"temp": 21.5}}' });
      const moveTo = select((me.namespaces ?? []).filter((n) => n.id !== at.ns && ['owner', 'edit'].includes(n.can)).map((n) => [n.id, n.name]));
      const mine = (k) => d.said.find((s) => s.to === id && s.key === k);
      return [
        row(link('\u2190 ' + t.tabDevices, at.ns, 'devices')), el('h1', null, dot(here), d.name, ' ', d.tags.map(chip)),
        section(t.state, part(() => { const keys = [...new Set([...Object.keys(here.state ?? {}), ...Object.keys(d.desired)])]; return [note(`${stateOf(here)[1]} \u00b7 ${ago(here.seen)}${d.via ? ' \u00b7 ' + t.via + ' ' + nameOf(d.via) : ''}${d.entry ? ' \u00b7 ' + t.joinNamed : ''}`), table(keys.map((k) => { const want = d.desired[k], so = JSON.stringify(want) === JSON.stringify(here.state?.[k]); return [[k, model.guards.some((g) => g.name === k && members(g.to).includes(here)) && [' ', chip(t.guard)]], el('strong', { textContent: show(here.state?.[k]) }), cell(so ? 'good' : 'soft', want === undefined ? '' : so ? '\u2713 ' + t.same : t.want + ': ' + show(want)), cell('end', can('use') && mine(k) && button(t.unsay, () => { sure(id, [k]); return inPlace('desired/unsay', { to: id, key: k }); }, { className: 'small' }))]; }))]; })),
        operate(d, here),
        can('use') && section(t.want, note(t.wantNote), row(field(t.key, key), field(t.value, value), button(t.set, async () => told(await desire(id, { [need(key, t.key)]: read(need(value, t.value)) })), { className: 'main' })), row(field(t.every, every), button(t.set, () => inPlace('desired', { to: id, set: { every: Number(every.value) } })))),
        section(t.commands, can('use') && [note(t.oneTimeNote), row(field(t.cname, cname), field(t.args, args), button(t.send, () => command(id, need(cname, t.cname), args.value), { className: 'main' }))],
          table(d.commands.map((c) => [c.name + (c.args === null ? '' : ' ' + show(c.args)), cell('soft', c.done ? t.cdone + (c.result && c.result !== 'null' ? ' ' + c.result : '') : c.expires > now() ? t.cwait : t.cover), cell('end soft', time(c.created))]))),
        graphs.length > 0 && section(t.graph, graphs.map((g) => part(() => [el('h3', null, link(g.name, at.ns, 'values', g.set, g.name)), graph(g, ...Object.values(spanOf(1)).reverse())]))),
        section(t.events, table(d.events.map((e) => [cell('soft', time(e.at)), happened(e), cell('long', e.data === undefined ? '' : show(e.data))]))),
        can('edit') && section(null, fold(t.settings, row(field(t.name, name), field(t.tags, tags)), row(field(t.silence, silence), field(t.via, via), field(t.dataset, into)), row(button(t.save, () => inPlace('devices/' + id, { name: need(name, t.name), tags: tagsOf(tags.value), ...(silence.value ? { silence: Number(silence.value) } : {}), via: via.value || null, dataset: into.value }))),
          note(t.newKeyNote), row(button(t.newKey, async () => { const k = await inPlace(`devices/${id}/key`, {}); once(t.keyOnce, [front.replace(/^http/, 'ws') + '/' + k.key, front + '/' + k.key, front + '/' + k.key + '/screen'], t.keyTwo); }), danger(t.remove, t.sureOne, async () => { await inPlace(`devices/${id}/remove`, {}); go(at.ns, 'devices'); }))),
          !d.via && me.namespaces.filter((n) => n.id !== at.ns && ['owner', 'edit'].includes(n.can)).length > 0 && fold(t.moveIt, note(t.moveNote), row(field(t.moveTo, moveTo), danger(t.move, t.sureMove, async () => { const m = await inPlace(`devices/${id}/move`, { to: moveTo.value }); go(m.ns, 'devices', m.id); }))),
          fold(t.tryIt, note(t.tryNote), stand, row(button(t.send, () => inPlace(`devices/${id}/try`, JSON.parse(stand.value)))))),
        lists(),
      ];
    };
  }

  // ---- one value laid over another ----
  const SPANS = [[1, t.day1], [3, t.day3], [30, t.day30], [365, t.day365]];
  const chooser = (list, now_, to) => el('div', { className: 'chips' }, list.map(([v, label]) => el('a', { className: 'chip' + (v === now_ ? ' here' : ''), href: hash(at.ns, 'values', ...to(v)), textContent: label })));
  /** Which value, of which Datasets? Only the names that more than one of them holds. */
  function overlaying() {
    const holds = (n) => model.datasets.filter((s) => n in s.names), names = [...new Set(model.datasets.flatMap((s) => Object.keys(s.names)))].filter((n) => holds(n).length > 1).sort();
    if (!names.length) return null;
    const name = select(names.map((n) => [n, n])), box = el('div', { className: 'chips' });
    const change = () => box.replaceChildren(...holds(name.value).map((s) => el('button', { type: 'button', className: 'chip', value: s.id, textContent: s.name, ariaPressed: 'false', onclick: (e) => { const b = e.currentTarget; b.ariaPressed = String(b.ariaPressed !== 'true'); } })));
    name.onchange = change; change();
    return section(null, fold(t.over, note(t.overNote), row(field(t.bPoint, name)), box, row(el('button', { type: 'button', className: 'main', textContent: t.overDo, onclick: quiet(async () => { const l = [...box.children].filter((b) => b.ariaPressed === 'true').map((b) => b.value); if (l.length < 2) throw new Error(t.overTwo); go(at.ns, 'values', 'over', name.value, 1, ...l.slice(0, 8)); await draw(); }) }))));
  }
  async function compared(name, days, ids) {
    const sets = ids.map((id) => model.datasets.find((s) => s.id === id)).filter(Boolean); if (!sets.length) throw new Error(t.gone);
    const got = await Promise.all(sets.map((s) => points(s.id, name, days))), g = over(sets.map((s, i) => [got[i], s.id, s.name])); model.graphs = [g];
    return () => [
      row(link('\u2190 ' + t.tabValues, at.ns, 'values')), el('h1', { textContent: name }), row(chooser(SPANS, days, (v) => ['over', name, v, ...ids])),
      section(null, part(() => graph(g, ...Object.values(spanOf(days)).reverse()))),
      section(t.latest, part(() => table(sets.map((s) => [link(s.name, at.ns, 'values', s.id, name), cell('end', el('b', { textContent: number(s.names[name]?.v) })), cell('end soft', time(s.names[name]?.t))])))),
    ];
  }
  /** What only a person may do: marked by the owner. */
  function guarding() {
    const name = input(), who = can('owner') && whom(t.who, ''); name.setAttribute('list', 'keys');
    return section(t.guard, note(t.guardNote), table(model.guards.map((g) => [called(g.to), g.name, cell('end', can('owner') && danger(t.remove, t.guardSure, () => inPlace('guards/remove', { to: g.to, name: g.name }), { className: 'small' }))])),
      who && fold(t.guardAdd, who.box, row(field(t.guardName, name), button(t.add, () => inPlace('guards', { to: who.value(), name: need(name, t.guardName) })))));
  }

  async function dataset(id, name, days, before) {
    const s = model.datasets.find((x) => x.id === id); if (!s) throw new Error(t.gone);
    const names = Object.keys(s.names), n = names.includes(name) ? name : names[0], [g, old] = n ? await Promise.all([points(id, n, days), before > 0 && points(id, n, days, before)]) : [];
    const drawn = old ? over([[g, id, t.this], [old, 'before', before === days && days < 365 ? t.wasBefore : t.wasYear, before]]) : g, nothing = old && !(old.points ?? old.hours).length; model.graphs = g ? [drawn] : [];
    return () => {
      const title = input({ maxLength: 60, value: s.name }), keep = input({ type: 'number', min: 1, max: 3650, value: s.days ?? '' }), label = input({ maxLength: 40, value: s.shown?.[n]?.label ?? '' }), unit = input({ maxLength: 12, value: s.shown?.[n]?.unit ?? '' }); // label, unit: a trial
      const any = { type: 'number', step: 'any' }, clockIn = { type: 'datetime-local' }, hv = input(any), hw = input(clockIn), hn = input({ maxLength: 200 }), af = input(clockIn), ao = input(clockIn), aa = input(any); // written by hand, put right: trials
      return [
        row(link('\u2190 ' + t.tabValues, at.ns, 'values')), el('h1', { textContent: s.name }),
        n && row(chooser(SPANS, days, (v) => [id, n, v]), names.length > 1 && chooser(names.map((x) => [x, x]), n, (v) => [id, v, days]), chooser([[0, t.alone], ...(days < 365 ? [[days, t.before]] : []), ...(days >= 30 ? [[365, t.yearAgo]] : [])], before, (v) => [id, n, days, ...(v ? [v] : [])])),
        n ? section((s.shown?.[n]?.label ? s.shown[n].label + ' (' + n + ')' : n), part(() => { const l = s.names[n]; return l && el('p', { className: 'figureNow' }, el('b', { textContent: number(l.v) }), s.shown?.[n]?.unit ? ' ' + s.shown[n].unit : null, ' ', el('span', { className: 'soft' }, time(l.t))); }), part(() => graph(drawn, ...Object.values(spanOf(days)).reverse())), nothing && note(t.noBefore),
          fold(t.asTable, table((g.points ? g.points.slice(-200).reverse().map(([t_, v, src]) => [when(t_), el('b', { textContent: number(v) }), cell('soft', nameOf(src)), can('edit') && id !== 'over' && cell('end', danger(t.forget, t.sureOne, () => inPlace(`datasets/${id}/forget`, { name: n, from: t_, to: t_ }), { className: 'small' }))].filter(Boolean)) : g.hours.slice(-200).reverse().map((h) => [when(h.t), el('b', { textContent: number(h.mean) }), cell('soft', number(h.lo) + ' \u2013 ' + number(h.hi)), cell('soft', nameOf(h.src))])))),
          row(el('a', { className: 'button', href: `api/namespaces/${at.ns}/datasets/${id}/csv?name=${n}`, textContent: t.csv }))) : note(t.noValues),
        can('edit') && n && section(t.shownAs, note(t.shownNote), row(field(t.label, label), field(t.unit, unit), button(t.save, () => inPlace('datasets/' + id, { shown: { [n]: label.value.trim() || unit.value.trim() ? { ...(label.value.trim() ? { label: label.value.trim() } : {}), ...(unit.value.trim() ? { unit: unit.value.trim() } : {}) } : null } })))),
        can('edit') && n && section(null, fold(t.byHandTitle, note(t.byHandNote), row(field(t.value, hv), field(t.hWhen, hw), field(t.hNote, hn), button(t.hWrite, async () => { await inPlace(`datasets/${id}/write`, { name: n, value: Number(need(hv, t.value)), ...(hw.value ? { time: new Date(hw.value).getTime() / 1000 } : {}), ...(hn.value.trim() ? { note: hn.value.trim() } : {}) }); }))),
          fold(t.adjTitle, note(t.adjNote), row(field(t.adjFrom, af), field(t.adjTo, ao), field(t.adjAdd, aa), danger(t.adjGo, t.sureOne, () => inPlace(`datasets/${id}/adjust`, { name: n, from: new Date(need(af, t.adjFrom)).getTime() / 1000, to: ao.value ? new Date(ao.value).getTime() / 1000 + 59 : now(), add: Number(need(aa, t.adjAdd)) }))), note(t.wipeNote), row(danger(t.wipe, t.sureOne, () => inPlace(`datasets/${id}/forget`, { name: n, from: new Date(need(af, t.adjFrom)).getTime() / 1000, to: ao.value ? new Date(ao.value).getTime() / 1000 + 59 : now() }))))),
        section(t.from, table(model.devices.filter((d) => s.from.includes(d.id)).map((d) => [[dot(d), link(d.name, at.ns, 'devices', d.id)], cell('end soft', time(d.seen))]))),
        can('edit') && section(null, fold(t.settings, row(field(t.name, title), field(t.days, keep)), note(t.daysNote), row(button(t.save, () => inPlace('datasets/' + id, { name: need(title, t.name), days: keep.value ? Number(keep.value) : null })), !s.from.length && danger(t.remove, t.sure, async () => { await inPlace(`datasets/${id}/remove`, {}); go(at.ns, 'values'); })))),
      ];
    };
  }

  async function workflow(id) {
    const f = await inPlace('flows/' + id);
    return () => {
      const box = el('textarea', { rows: 14, value: JSON.stringify(f.flow, null, 1) }), past = el('div'); box.dataset.was = box.value;
      const phone = typeof f.flow.when.hook === 'string';
      return [
        row(link('\u2190 ' + t.tabFlows, at.ns, 'flows')), el('h1', null, f.flow.name, ' ', chip(f.enabled ? t.on : t.off)),
        section(null, text(trigger(f.flow.when)), f.next && note(t.nextRun + ': ' + when(f.next)), f.flow.when.hand && f.enabled && can('use') && row(button(t.startNow, () => inPlace(`flows/${id}/start`, {}), { className: 'main' })), can('edit') && [row(button(f.enabled ? t.turnOff : t.turnOn, () => inPlace(`flows/${id}/enable`, { on: !f.enabled })),
          el('button', { type: 'button', textContent: t.tryPast, onclick: quiet(async () => past.replaceChildren(...flat([would(await inPlace('flows/try', JSON.parse(box.value)))]))) }),
          f.flow.when.hook && button(t.hookKey, async () => { const k = await inPlace(`flows/${id}/key`, {}); once(t.hookOnce, [front + '/' + k.key, ...(phone ? [JSON.stringify({ event: f.flow.when.event ?? 'arrived', place: f.flow.when.place ?? 'home' })] : [])], phone && t.hookBody); })), past]),
        section(t.runs, f.runs.length ? f.runs.map((r, i) => el('details', { open: i === 0 }, el('summary', null, when(r.started), ' ', chip(t['run_' + r.status] ?? r.status), ' ', el('span', { className: 'soft', textContent: [r.device && nameOf(r.device), say(r.cause)].filter(Boolean).join(' \u00b7 ') })),
          table(r.trace.map((x) => [cell('soft', x.step), say(x.what)])), can('edit') && ['waiting', 'out'].includes(r.status) && row(button(t.stop, () => inPlace(`flows/${id}/cancel`, { run: r.id }), { className: 'small' })))) : note(t.none)),
        section(t.json, box, can('edit') && row(button(t.save, () => inPlace('flows/' + id, JSON.parse(box.value)), { className: 'main' }), f.before && button(t.flowBack, () => inPlace(`flows/${id}/back`, {})), danger(t.remove, t.sureOne, async () => { await inPlace(`flows/${id}/remove`, {}); go(at.ns, 'flows'); }))),
      ];
    };
  }

  // ---- notices to this browser ----
  const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  async function pushing() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return () => note(t.pushNo);
    try {
      const info = await api('push'), reg = await navigator.serviceWorker.register('sw.js'), have = await reg.pushManager.getSubscription();
      return () => row(have ? button(t.pushOff, async () => { await api('push/unsubscribe', { endpoint: have.endpoint }); await have.unsubscribe(); }) : button(t.pushOn, async () => {
        if ((await Notification.requestPermission()) !== 'granted') throw new Error(t.pushDenied);
        await api('push/subscribe', (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64(info.key) })).toJSON());
      }), button(t.pushTest, () => api('push/test', { text: 'OK' })), el('span', { className: 'soft', textContent: t.pushCount + info.browsers }));
    } catch (e) { return () => note(t.pushNo + ' (' + e.message + ')'); }
  }

  // ---- getting in ----
  async function addPasskey(code, name) {
    const o = await api('passkey/start', { code, name });
    o.challenge = unb64(o.challenge); o.user.id = unb64(o.user.id);
    o.excludeCredentials = o.excludeCredentials.map((c) => ({ ...c, id: unb64(c.id) }));
    const { response: r } = await navigator.credentials.create({ publicKey: o });
    await api('passkey/finish', { code, name, clientDataJSON: b64(r.clientDataJSON), authenticatorData: b64(r.getAuthenticatorData()), publicKey: b64(r.getPublicKey()) });
  }
  async function signIn() {
    const o = await api('signin/start', {}); o.challenge = unb64(o.challenge);
    const { id, response: r } = await navigator.credentials.get({ publicKey: o });
    await api('signin/finish', { id, clientDataJSON: b64(r.clientDataJSON), authenticatorData: b64(r.authenticatorData), signature: b64(r.signature) });
  }
  function outside() {
    const said = new URLSearchParams(location.hash.slice(1)), invited = said.get('invite'), code = said.get('setup') || invited;
    if (!window.PublicKeyCredential) return text(t.unsupported, 'bad');
    if (code) return [note(invited ? t.inviteNote : t.firstNote), button(invited ? t.invite : t.first, async () => { await addPasskey(code); history.replaceState(null, '', location.pathname); await signIn(); }, { className: 'main' })];
    return me.hasPasskey ? [button(t.enter, signIn, { className: 'main' }), note(me.made ? t.lostMade : t.lost)] : text(t.noKey);
  }

  // ---- where you are ----
  const hash = (...to) => '#/' + to.map(encodeURIComponent).join('/');
  const go = (...to) => { history.pushState(null, '', hash(...to)); };
  const NAV = [['', 'tabHome'], ['devices', 'tabDevices'], ['values', 'tabValues'], ['act', 'tabAct'], ['flows', 'tabFlows'], ['boards', 'tabBoards'], ['log', 'tabLog'], ['place', 'tabPlace', 'edit']];
  function where() {
    const [ns, tab = '', ...rest] = location.hash.startsWith('#/') ? location.hash.slice(2).split('/').filter(Boolean).map(decodeURIComponent) : [];
    let last; try { last = localStorage.getItem('ns'); } catch { /* not kept */ }
    const here = me.namespaces.find((n) => n.id === ns) ?? me.namespaces.find((n) => n.id === last) ?? me.namespaces[0];
    if (!here) return { tab: 'all', rest: [], nowhere: true };
    try { localStorage.setItem('ns', here.id); } catch { /* not kept */ }
    return { ns: here.id, name: here.name, can: here.can, tab: ns === 'all' ? 'all' : here.id === ns ? tab : '', rest: here.id === ns ? rest : [] };
  }
  const main = el('main'); let head = null;
  async function draw(unasked = false) {
    if (!unasked) asked = true;
    const turn = ++turns, old = at.ns, page = [at.ns, at.tab, ...(at.rest ?? [])].join('/');
    try {
      const got = await api('state'); if (turn !== turns) return;
      me = got;
      if (me.viewer) { location.replace(new URL('view/', base).href); return; } // a trial (made.js): a viewer gets the page for looking at values, and not this one
      if (me.first) once(t.keepUrl, [base]);
      if (!me.signedIn) { at = {}; listen(); parts = []; head = null; root.replaceChildren(el('main', { className: 'door' }, el('h1', { textContent: t.title }), section(null, outside())), saying); return; }
      at = where(); if (at.ns !== old) model = {};
      const build = await (TABS[at.tab || 'home'] ?? TABS.home)(...at.rest); if (turn !== turns) return;
      if (unasked && typing()) return later(); // they began to type while it was fetched
      const pick = me.namespaces.length > 1 && select(me.namespaces.map((n) => [n.id, n.name]), at.ns, { ariaLabel: t.spaces, onchange: (e) => { go(e.currentTarget.value); draw(); } });
      const nav = el('nav', { ariaLabel: t.menu }, at.ns && NAV.filter(([, , level]) => !level || can(level)).map(([tab, word]) => el('a', { href: hash(at.ns, ...(tab ? [tab] : [])), textContent: t[word], className: at.tab === tab ? 'here' : '' })), el('a', { href: hash('all'), textContent: t.tabAll, className: at.tab === 'all' ? 'here' : '' }));
      const left = head?.querySelector('nav')?.scrollLeft ?? 0; // the row of tabs stays where it was moved to
      head = el('header', null, el('div', { className: 'in' }, el('div', { className: 'top' }, el('strong', { textContent: t.title }), me.guest && el('span', { className: 'soft', textContent: t[at.can] ? `${me.name} · ${t[at.can]}` : me.name }), pick), nav));
      parts = [];
      main.replaceChildren(...flat([shownBox(), at.nowhere && note(t.noPlace), build()]));
      root.replaceChildren(head, main, saying); nav.scrollLeft = left; nav.querySelector('.here')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      if (page !== [at.ns, at.tab, ...at.rest].join('/')) scrollTo(0, 0);
      for (const b of parts) b.again(); // now that it has its width
      listen();
    } catch (e) {
      if (turn !== turns) return;
      if (e.status === 404 && at.rest?.length) { go(at.ns, at.tab); return draw(); } // it is gone: back to the list
      if (!root.contains(main)) root.replaceChildren(main, saying);
      tell(false, t.failed + e.message);
      return false;
    } finally { if (turn === turns) asked = false; }
  }
  addEventListener('hashchange', () => { shown = null; draw(); });
  draw();
}
