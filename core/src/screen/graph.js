// A graph: values over time, one line for each device (or for whatever "lines" lists). It runs in the browser, and is
// handed over as text together with the page that uses it (screen.js): the owner's screen, and the page for looking
// at values. So it uses nothing but what it is lent: how the page builds its parts, its words, and how it names a line.
export function graph({ el, note, when, number, lang, t, lines, label }, got, from, to) {
  const W = Math.max(280, Math.min(960, innerWidth - 32) - 34), H = 220, L = 46, B = 22, NS = 'http://www.w3.org/2000/svg';
  const every = got.every ?? 3600; // what a line of got.hours stands for: an hour, or a day
  const points = got.points ?? got.hours.map((h) => [h.t + every / 2, h.mean, h.src, h.lo, h.hi]);
  if (!points.length) return note(t.none);
  const s = (tag, props, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(props)) e.setAttribute(k, v); e.append(...kids); return e; };
  const by = new Map(); for (const p of points) (by.get(p[2]) ?? by.set(p[2], []).get(p[2])).push(p);
  // A line is a device, or what got.names says (when Datasets or spans of time are laid over each other). The colour
  // belongs to it, not to its rank: the order is that of the list of devices, or of got.names.
  const all_ = lines;
  const order = [...by.keys()].sort((a, b) => all_.indexOf(a) - all_.indexOf(b)), colour = (src) => (order.indexOf(src) < 4 ? 's' + order.indexOf(src) : 'other');
  const all = points.flatMap((p) => (p.length > 3 && order.length === 1 ? [p[3], p[4]] : [p[1]]));
  let lo = Infinity, hi = -Infinity; for (const v of all) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (lo === hi) { const by_ = Math.abs(lo) * 0.05 || 1; lo -= by_; hi += by_; }
  const raw = (hi - lo) / 4, unit = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((k) => k * unit).find((k) => k >= raw);
  lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
  const x = (at_) => L + ((at_ - from) / (to - from)) * (W - L - 6), y = (v) => H - B - ((v - lo) / (hi - lo)) * (H - B - 10);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'graph', role: 'img', tabindex: 0, 'aria-label': got.label });
  for (let v = lo; v <= hi + step / 2; v += step) svg.append(s('line', { x1: L, x2: W, y1: y(v), y2: y(v), class: 'grid' }), s('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end' }, String(Number(v.toPrecision(6)))));
  const wide = (to - from) / Math.max(2, Math.floor((W - L) / 80)), gap = [900, 1800, 3600, 7200, 10800, 21600, 43200, 86400, 172800, 432000, 864000, 2592000, 7776000].find((g) => g >= wide) ?? wide, shift = new Date().getTimezoneOffset() * 60;
  for (let at_ = Math.ceil((from - shift) / gap) * gap + shift; at_ <= to; at_ += gap) { const d = new Date(at_ * 1000); svg.append(s('text', { x: x(at_), y: H - 4, 'text-anchor': x(at_) < L + 20 ? 'start' : x(at_) > W - 24 ? 'end' : 'middle' }, gap < 86400 && (d.getHours() || d.getMinutes()) ? d.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString(lang, { month: 'numeric', day: 'numeric' }))); }
  for (const src of [...order].reverse()) {
    const l = by.get(src).sort((a, b) => a[0] - b[0]), steps = l.slice(1).map((p, i) => p[0] - l[i][0]).sort((a, b) => a - b), silence = Math.max(3 * (steps[Math.floor(steps.length / 2)] ?? 0), got.hours ? 2 * every : 600);
    // Where nothing was heard, there is no line. More points than the screen can show are drawn as the span they fill.
    let path = '', last = null, col = null, seen = [];
    const put = () => { for (const p of seen) { path += (last === null || p[0] - last > silence ? 'M' : 'L') + x(p[0]).toFixed(1) + ' ' + y(p[1]).toFixed(1); last = p[0]; } seen = []; };
    for (const p of l) { const c = l.length > 2 * W ? Math.floor(x(p[0])) : p[0]; if (c !== col) { put(); col = c; } if (seen.length < 2) seen.push(p); else { const [a, b] = seen[0][1] <= seen[1][1] ? [0, 1] : [1, 0]; if (p[1] < seen[a][1]) seen.splice(a, 1, p); else if (p[1] > seen[b][1]) seen.splice(b, 1, p); seen.sort((m, n) => m[0] - n[0]); } }
    put();
    if (got.hours && order.length === 1) svg.append(s('path', { d: 'M' + [...l.map((p) => x(p[0]).toFixed(1) + ' ' + y(p[4]).toFixed(1)), ...[...l].reverse().map((p) => x(p[0]).toFixed(1) + ' ' + y(p[3]).toFixed(1))].join('L') + 'Z', class: 'span ' + colour(src) }));
    svg.append(s('path', { d: path, class: 'line ' + colour(src) }));
    const end = l.at(-1); svg.append(s('circle', { cx: x(end[0]), cy: y(end[1]), r: 4, class: 'end-dot ' + colour(src) }));
  }
  const hair = s('line', { y1: 10, y2: H - B, class: 'hair', visibility: 'hidden' }), tip = el('div', { className: 'tip', hidden: true }); svg.append(hair);
  const times = [...new Set(points.map((p) => p[0]))].sort((a, b) => a - b); let i = times.length - 1;
  const point = (n) => {
    i = Math.max(0, Math.min(times.length - 1, n)); const at_ = times[i], X = x(at_);
    hair.setAttribute('x1', X); hair.setAttribute('x2', X); hair.setAttribute('visibility', 'visible');
    const near = order.map((src) => [src, by.get(src).reduce((a, b) => (Math.abs(b[0] - at_) < Math.abs(a[0] - at_) ? b : a))]).filter(([, p]) => Math.abs(p[0] - at_) <= (got.hours ? every : 900));
    tip.replaceChildren(el('div', { className: 'soft', textContent: when(at_) }), ...near.slice(0, 8).map(([src, p]) => el('div', null, el('i', { className: 'key ' + colour(src) }), el('b', { textContent: number(p[1]) }), p.length > 3 ? ` (${number(p[3])} \u2013 ${number(p[4])})` : '', order.length > 1 ? ' ' + label(src) : '')));
    tip.hidden = false; const k = svg.clientWidth / W; tip.style.left = Math.max(0, Math.min(X * k + 10, svg.clientWidth - tip.offsetWidth - 4)) + 'px';
  };
  const away = () => { tip.hidden = true; hair.setAttribute('visibility', 'hidden'); };
  svg.addEventListener('pointermove', (e) => { const r = svg.getBoundingClientRect(), at_ = from + (((e.clientX - r.left) * W / r.width - L) / (W - L - 6)) * (to - from); let a = 0, b = times.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (times[m] < at_) a = m; else b = m; } point(Math.abs(times[a] - at_) < Math.abs(times[b] - at_) ? a : b); });
  svg.addEventListener('pointerleave', away); svg.addEventListener('blur', away); svg.addEventListener('focus', () => { if (svg.matches(':focus-visible')) point(i); });
  svg.addEventListener('keydown', (e) => { const by_ = { ArrowLeft: -1, ArrowRight: 1, Home: -1e9, End: 1e9 }[e.key]; if (by_) { e.preventDefault(); point(i + by_); } });
  return [el('div', { className: 'figure' }, svg, tip),
    order.length > 1 && el('div', { className: 'legend' }, order.slice(0, 4).map((src) => el('span', null, el('i', { className: 'key ' + colour(src) }), label(src))), order.length > 4 && el('span', null, el('i', { className: 'key other' }), t.others)),
    got.hours && note(every > 3600 ? t.meanDay : t.mean)];
}
