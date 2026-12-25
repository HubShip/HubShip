// The page for looking at values. It is a page of its own, next to the owner's screen (<door>/view/), and one gets in
// the same way: the same passkey, the same people, the same places each may see. It only looks: nothing is changed
// from here, and what is looked at is said by its address, so a bookmark brings the same view back.
// Like screen/app.js it is handed to the browser as text, so nothing outside this one function can be used in it.
//
// What looking costs (check 28): the page, "who am I", and one connection. Everything after that travels over that
// one connection and wakes nothing else: which values there are, the values of any day, and the new ones as they come.
export function view(T, GRAPH) {
  const lang = (navigator.language || 'en').startsWith('ja') ? 'ja' : 'en', t = T[lang];
  const root = document.getElementById('app'), DAY = 86400;
  document.documentElement.lang = lang; document.title = t.title;

  const flat = (kids) => kids.flat(9).filter((k) => k !== null && k !== undefined && k !== false && k !== '');
  const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...flat(kids)); return e; };
  const note = (words) => el('p', { textContent: words, className: 'note' });
  const section = (title, ...kids) => el('section', null, title && el('h2', { textContent: title }), kids);
  const button = (label, onclick, props) => el('button', { type: 'button', textContent: label, onclick, ...props });
  const chip = (k, label, on, onclick) => { const b = button(label, onclick, { className: 'chip' }); b.setAttribute('aria-pressed', String(on)); b.dataset.k = k; return b; };
  const when = (x) => new Date(x * 1000).toLocaleString(lang, { dateStyle: 'short', timeStyle: 'short' });
  const number = (v) => (typeof v === 'number' ? v.toLocaleString(lang, { maximumSignificantDigits: 5, useGrouping: Math.abs(v) >= 10000 }) : '\u2014');

  let ahead = 0; // how far the clock of the place is ahead of this browser's
  const now = () => Date.now() / 1000 + ahead;
  async function api(path, body) {
    const r = await fetch('../api/' + path, body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) });
    const data = await r.json().catch(() => ({})), theirs = Date.parse(r.headers.get('Date')) / 1000 - Date.now() / 1000;
    if (Number.isFinite(theirs)) ahead = Math.abs(theirs) < 3 ? 0 : theirs;
    if (!r.ok) throw new Error(data.error || r.status);
    return data;
  }

  // ---- what is looked at: #/<Namespace>/<today | yesterday | 7 | 30 | 365 | 2026-12-24>/<Dataset>.<name>,<Dataset>.<name>[/<sum | rise>] ----
  const SPANS = [['today', t.today], ['yesterday', t.yesterday], ['7', t.days7], ['30', t.days30], ['365', t.days365]];
  let me = null, at = { ns: '', span: 'today', show: null, how: 'value' }, sets = null, got = new Map(), wrong = '', turn = 0;
  function read() {
    let h = location.hash; if (!h.startsWith('#/')) try { h = localStorage.getItem('view') ?? ''; } catch { /* not kept */ }
    const [ns = '', span = '', show, how] = h.startsWith('#/') ? h.slice(2).split('/').map(decodeURIComponent) : [];
    at = { ns, span: SPANS.some(([k]) => k === span) || /^\d{4}-\d\d-\d\d$/.test(span) ? span : 'today', show: show === undefined ? null : show.split(',').filter((k) => /^[\w-]+\.[a-z][a-z0-9_]*$/.test(k)), how: ['sum', 'rise'].includes(how) ? how : 'value' };
  }
  function keep() {
    history.replaceState(null, '', '#/' + [at.ns, at.span, ...(at.show ? [at.show.join(','), ...(at.how === 'value' ? [] : [at.how])] : [])].join('/'));
    try { localStorage.setItem('view', location.hash); } catch { /* not kept */ }
  }
  const start = (d, plus = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + plus).getTime() / 1000;
  /** From when to when, by the clock of this browser: whole days, so that a day looks the same whenever it is opened. */
  function span() {
    const today = new Date(now() * 1000);
    if (at.span === 'today') return [start(today), start(today, 1)];
    if (at.span === 'yesterday') return [start(today, -1), start(today)];
    if (/^\d+$/.test(at.span)) return [start(today, 1 - Number(at.span)), start(today, 1)];
    const [y, m, d] = at.span.split('-').map(Number), day = new Date(y, m - 1, d);
    return [start(day), start(day, 1)];
  }
  /** Up to three days: every value. Up to a month: a line an hour. Longer: a line a day, by the days of this browser. */
  const by = ([from, to]) => (to - from <= 3 * DAY + 7200 ? (at.how === 'value' ? {} : { by: 'hour' }) : to - from <= 32 * DAY ? { by: 'hour' } : { by: 'day', east: -new Date().getTimezoneOffset() * 60 });
  /** What is drawn of each line of an hour or a day: its mean, the sum of what came in it (rain, pieces), or how far a
   *  count that only goes up rose in it (up to where the next line begins; a count that began anew counts as nothing). */
  function drawnOf(rows) {
    const out = new Map(), before = new Map();
    if (at.how !== 'rise') { for (const h of rows) out.set(h, at.how === 'sum' ? h.mean * h.n : h.mean); return out; }
    for (const h of [...rows].sort((a, b) => a.t - b.t)) { const p = before.get(h.src); if (p) out.set(p, Math.max(0, h.lo - p.lo)); before.set(h.src, h); out.set(h, Math.max(0, h.hi - h.lo)); }
    return out;
  }

  // ---- the one connection: it tells what happens, and answers what is asked ----
  let ear = null, falls = 0, asking = new Map(), next = 1;
  function listen() {
    const old = ear; ear = null; old?.close();
    if (!at.ns) return;
    const mine = ear = new WebSocket(new URL('../api/namespaces/' + at.ns + '/live', location.href).href.replace(/^http/, 'ws'));
    mine.onopen = () => { if (ear !== mine) return; falls = 0; got.clear(); load(true); };
    mine.onmessage = ({ data }) => {
      if (ear !== mine || data === 'pong') return;
      let m; try { m = JSON.parse(data); } catch { return; }
      if (m.bye) { at.ns = ''; begin(); return; }
      if (Number.isInteger(m.id)) { asking.get(m.id)?.(m); asking.delete(m.id); } else if (m.dataset) heard(m);
    };
    mine.onclose = () => {
      if (ear !== mine) return;
      ear = null; for (const answer of asking.values()) answer({ error: 'closed' }); asking.clear(); draw();
      setTimeout(() => { if (!ear && !document.hidden) (falls > 2 ? begin : listen)(); }, Math.min(60_000, 1000 * 2 ** falls++)); // it may be that this is no longer let in
    };
  }
  const ask = (what) => new Promise((done) => { if (ear?.readyState !== 1) { done({ error: 'closed' }); return; } const id = next++; asking.set(id, done); ear.send(JSON.stringify({ id, ...what })); });
  setInterval(() => { if (ear?.readyState === 1 && !document.hidden) ear.send('ping'); }, 50_000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !ear && me?.signedIn) { falls = 0; listen(); } });

  // ---- the values ----
  const keyOf = (set, name) => set + '.' + name, part = (k, sp) => k + ' ' + sp[0] + ' ' + sp[1] + ' ' + (by(sp).by ?? '');
  const shown = () => (sets ?? []).flatMap((s) => Object.keys(s.names).map((n) => ({ key: keyOf(s.id, n), set: s, name: n }))).filter((x) => at.show.includes(x.key));
  /** Asks for what is shown and not yet here. One message, one answer, however many lines. */
  async function load(again = false) {
    const mine = ++turn, sp = span(), need = [];
    if (again || !sets) need.push('sets');
    const r0 = need.length ? await ask({ sets: true }) : null;
    if (mine !== turn) return;
    if (r0) { if (!r0.sets) { wrong = r0.error === 'closed' ? '' : r0.error ?? ''; draw(); return; } sets = r0.sets; }
    if (at.show === null) at.show = sets.flatMap((s) => Object.keys(s.names).map((n) => keyOf(s.id, n))).slice(0, 8); // the first time: what there is
    const missing = shown().filter((x) => !got.has(part(x.key, sp)));
    if (missing.length) {
      const r = await ask({ read: missing.map((x) => ({ set: x.set.id, name: x.name, from: sp[0], to: sp[1] - 1, ...by(sp) })) });
      if (mine !== turn) return;
      if (!r.read) { wrong = r.error === 'closed' ? '' : r.error ?? ''; draw(); return; }
      missing.forEach((x, i) => { if (r.read[i] && !r.read[i].error) got.set(part(x.key, sp), r.read[i]); });
    }
    wrong = ''; keep(); draw();
  }
  let soon = 0;
  /** A new value, as it comes: onto the line it belongs to, and it is the newest of its name. */
  function heard(m) {
    const s = at.show && sets?.find((x) => x.id === m.dataset); if (!s) return;
    if (!(m.name in s.names)) { s.names[m.name] = null; if (at.show.length < 8 && !at.show.includes(keyOf(s.id, m.name))) { at.show.push(keyOf(s.id, m.name)); load(); } } // a name that is new
    if (!(s.names[m.name]?.t > m.t)) s.names[m.name] = { device: m.device, t: m.t, v: m.v };
    const sp = span(), g = got.get(part(keyOf(s.id, m.name), sp));
    if (g?.points && m.t >= sp[0] && m.t < sp[1]) g.points.push([m.t, m.v, m.device]);
    soon ||= setTimeout(() => { soon = 0; if (!root.querySelector('.tip:not([hidden])') && !document.activeElement?.matches('input, select')) draw(); }, 300); // many at once are drawn once; not under a hand
  }

  // ---- the page ----
  function draw() {
    if (!me?.signedIn || !at.ns) return;
    const sp = span(), lines = shown(), names = [...new Set(lines.map((x) => x.name))], here = me.namespaces.find((n) => n.id === at.ns), held = document.activeElement?.dataset?.k;
    const d = new Date(now() * 1000), today = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
    const place = me.namespaces.length > 1 && el('select', { 'aria-label': t.place, onchange: (e) => { at = { ns: e.target.value, span: at.span, show: null, how: at.how }; sets = null; got.clear(); keep(); draw(); listen(); } }, me.namespaces.map((n) => el('option', { value: n.id, textContent: n.name, selected: n.id === at.ns })));
    const day = el('input', { type: 'date', 'aria-label': t.day, value: /-/.test(at.span) ? at.span : '', max: today, onchange: (e) => { if (e.target.value) { at.span = e.target.value; load(); } } });
    const pick = (x) => chip(x.key, x.set.name + ' \u00b7 ' + x.name, at.show?.includes(x.key), () => { at.show = at.show.includes(x.key) ? at.show.filter((k) => k !== x.key) : [...at.show, x.key]; keep(); draw(); load(); });
    const all = (sets ?? []).flatMap((s) => Object.keys(s.names).map((n) => ({ key: keyOf(s.id, n), set: s, name: n })));
    root.replaceChildren(
      el('header', null, el('div', { className: 'in' }, el('div', { className: 'top' }, el('strong', { textContent: t.title }), !place && here && el('span', { className: 'soft', textContent: here.name }), el('span', { id: 'live', className: 'soft' }, el('i', { className: 'dot ' + (ear?.readyState === 1 ? 'talking' : 'silent') }), ear?.readyState === 1 ? t.live : t.apart), place))),
      el('main', null,
        wrong && el('p', { className: 'bad', textContent: t.failed + wrong }),
        section(null,
          el('div', { className: 'chips', id: 'spans' }, SPANS.map(([k, label]) => chip(k, label, at.span === k, () => { at.span = k; draw(); load(); })), day, button(t.again, () => { got.clear(); load(true); }, { className: 'small' })),
          sets && (all.length ? el('div', { className: 'chips', id: 'what' }, all.map(pick)) : note(t.noValues)),
          sets && all.length > 0 && el('div', { className: 'chips', id: 'how' }, [['value', t.asValue], ['sum', t.asSum], ['rise', t.asRise]].map(([k, label]) => chip('how ' + k, label, at.how === k, () => { at.how = k; keep(); draw(); load(); })))),
        names.map((name) => {
          const mine = lines.filter((x) => x.name === name), each = mine.map((x) => [got.get(part(x.key, sp)), x]).filter(([g]) => g);
          if (!each.length) return section(name, note(t.loading));
          // Several Datasets as one graph: a line is a Dataset, or a device in it when several fill one.
          const labels = new Map(), kind = each[0][0].hours ? 'hours' : 'points', one = { label: name, names: labels, every: each[0][0].every, [kind]: [] };
          for (const [g, x] of each) {
            const rows = g[kind] ?? [], as = kind === 'hours' && at.how !== 'value' ? drawnOf(rows) : null, srcs = [...new Set(rows.map((p) => (kind === 'hours' ? p.src : p[2])))];
            for (const src of srcs) labels.set(x.key + ' ' + src, srcs.length > 1 ? x.set.name + ' \u00b7 ' + src : x.set.name);
            for (const p of rows) one[kind].push(kind === 'hours' ? { ...p, src: x.key + ' ' + p.src, ...(as ? { mean: as.get(p), lo: as.get(p), hi: as.get(p) } : {}) } : [p[0], p[1], x.key + ' ' + p[2]]);
          }
          return section(name,
            el('div', { className: 'cards' }, mine.map((x) => { const l = x.set.names[name], rows = got.get(part(x.key, sp))?.hours; if (at.how !== 'value') return el('div', null, el('span', { className: 'soft', textContent: x.set.name }), el('br'), el('b', { textContent: rows ? number([...drawnOf(rows).values()].reduce((sum, v) => sum + v, 0)) : '\u2014' }), el('br'), el('span', { className: 'soft', textContent: at.how === 'sum' ? t.total : t.risen })); return el('div', null, el('span', { className: 'soft', textContent: x.set.name }), el('br'), el('b', { textContent: l ? number(l.v) : '\u2014' }), el('br'), el('span', { className: 'soft', textContent: l ? when(l.t) : t.none })); })),
            GRAPH({ el, note, when, number, lang, t: at.how === 'sum' ? { ...t, mean: t.sumHour, meanDay: t.sumDay } : at.how === 'rise' ? { ...t, mean: t.riseHour, meanDay: t.riseDay } : t, lines: [...labels.keys()], label: (src) => labels.get(src) ?? src }, one, sp[0], sp[1]));
        }),
        el('p', { className: 'note' }, el('a', { href: '../', textContent: t.toOwner }))));
    if (held) [...root.querySelectorAll('button.chip')].find((b) => b.dataset.k === held)?.focus(); // drawn again under a key that was pressed
  }

  // ---- getting in: the same passkey as the owner's screen ----
  const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64 = (x) => Uint8Array.from(atob(x.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  async function signIn() {
    const o = await api('signin/start', {}); o.challenge = unb64(o.challenge);
    const { id, response: r } = await navigator.credentials.get({ publicKey: o });
    await api('signin/finish', { id, clientDataJSON: b64(r.clientDataJSON), authenticatorData: b64(r.authenticatorData), signature: b64(r.signature) });
  }
  const door = (...kids) => root.replaceChildren(el('main', { className: 'door' }, el('h1', { textContent: t.title }), section(null, kids)));
  async function begin() {
    const old = ear; ear = null; old?.close();
    try { me = await api('state'); } catch (e) { door(el('p', { className: 'bad', textContent: t.failed + e.message })); return; }
    if (!me.signedIn) {
      const said = el('p', { className: 'bad' });
      door(!window.PublicKeyCredential ? el('p', { className: 'bad', textContent: t.unsupported }) : me.hasPasskey ? button(t.enter, async () => { try { await signIn(); await begin(); } catch (e) { said.textContent = t.failed + e.message; } }, { className: 'main' }) : note(t.noKey), said, el('p', { className: 'note' }, el('a', { href: '../', textContent: t.toOwner })));
      return;
    }
    if (!me.namespaces.length) { door(note(t.noPlace)); return; }
    if (!me.namespaces.some((n) => n.id === at.ns)) at = { ns: me.namespaces[0].id, span: at.span, show: null, how: at.how };
    sets = null; got.clear(); draw(); listen();
  }
  addEventListener('hashchange', () => { const was = at.ns; read(); if (at.ns !== was) begin(); else load(); });
  let wide = 0; addEventListener('resize', () => { clearTimeout(wide); wide = setTimeout(draw, 200); });
  read(); begin();
}
