// A graph: one field over time, a line for each device. It runs in the browser.
export function graph({ el, t, lang, zone, when }, { lines, from, to, name, unit, label, half }) {
  const all = Math.min(1184, innerWidth) - 32, W = Math.max(280, (half && innerWidth > 1040 ? (all - 16) / 2 : all) - 43), H = 210, L = 50, B = 22, NS = 'http://www.w3.org/2000/svg';
  const s = (tag, props, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(props)) e.setAttribute(k, v); e.append(...kids); return e; };
  const number = (v) => Number(v.toPrecision(5)).toLocaleString(lang) + (unit ? ' ' + unit : '');
  const colour = (i) => (i < 4 ? 's' + i : 'other'), steps = lines.some((l) => l.points[0]?.length > 2), one = lines.length === 1;
  let lo = Infinity, hi = -Infinity; for (const l of lines) for (const p of l.points) { const a = one && p.length > 2 ? p[2] : p[1], b = one && p.length > 2 ? p[3] : p[1]; if (a < lo) lo = a; if (b > hi) hi = b; }
  if (lo === hi) { const d = Math.abs(lo) * 0.05 || 1; lo -= d; hi += d; }
  const raw = (hi - lo) / 4, ten = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((k) => k * ten).find((k) => k >= raw);
  lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
  const x = (ms) => L + ((ms - from) / (to - from)) * (W - L - 8), y = (v) => H - B - ((v - lo) / (hi - lo)) * (H - B - 10);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'graph', role: 'img', tabindex: 0, 'aria-label': name });
  for (let v = lo; v <= hi + step / 2; v += step) svg.append(s('line', { x1: L, x2: W, y1: y(v), y2: y(v), class: 'grid' }), s('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end' }, Number(v.toPrecision(6)).toLocaleString(lang)));
  // The clock on the wall of HubShip, whatever the clock of this browser says.
  const ahead = (ms) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(ms).map((q) => [q.type, Number(q.value)])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(ms / 60000) * 60000; };
  const MIN = 60000, wide = (to - from) / Math.max(2, Math.floor((W - L) / 76)), gap = [5, 10, 15, 30, 60, 120, 180, 360, 720, 1440, 2880, 7200, 14400, 43200, 129600].map((m) => m * MIN).find((g) => g >= wide) ?? wide, shift = ahead(from);
  for (let l = Math.ceil((from + shift) / gap) * gap; l - shift <= to; l += gap) { const ms = l - shift, X = x(ms), midnight = l % 86400000 === 0; svg.append(s('text', { x: X, y: H - 4, 'text-anchor': X < L + 16 ? 'start' : X > W - 24 ? 'end' : 'middle' }, new Date(ms).toLocaleString(lang, midnight ? { timeZone: zone, month: 'numeric', day: 'numeric' } : { timeZone: zone, hour: '2-digit', minute: '2-digit' }))); }
  lines.forEach((l, i) => {
    const gaps = l.points.slice(1).map((p, k) => p[0] - l.points[k][0]).sort((a, b) => a - b), silence = Math.max(3 * (gaps[gaps.length >> 1] ?? 0), 10 * MIN); // where nothing was heard, there is no line
    let path = '', last = null; for (const p of l.points) { path += (last === null || p[0] - last > silence ? 'M' : 'L') + x(p[0]).toFixed(1) + ' ' + y(p[1]).toFixed(1); last = p[0]; }
    if (one && steps) svg.append(s('path', { d: 'M' + [...l.points.map((p) => x(p[0]).toFixed(1) + ' ' + y(p[3]).toFixed(1)), ...[...l.points].reverse().map((p) => x(p[0]).toFixed(1) + ' ' + y(p[2]).toFixed(1))].join('L') + 'Z', class: 'span ' + colour(i) }));
    svg.append(s('path', { d: path, class: 'line ' + colour(i) }));
    const end = l.points.at(-1); svg.append(s('circle', { cx: x(end[0]), cy: y(end[1]), r: 4, class: 'end-dot ' + colour(i) }));
  });
  const hair = s('line', { y1: 10, y2: H - B, class: 'hair', visibility: 'hidden' }), tip = el('div', { className: 'tip', hidden: true }); svg.append(hair);
  const times = [...new Set(lines.flatMap((l) => l.points.map((p) => p[0])))].sort((a, b) => a - b); let at = times.length - 1;
  const point = (n) => {
    at = Math.max(0, Math.min(times.length - 1, n)); const ms = times[at], X = x(ms); for (const k of ['x1', 'x2']) hair.setAttribute(k, X); hair.setAttribute('visibility', 'visible');
    const near = lines.map((l, i) => [i, l.points.reduce((a, b) => (Math.abs(b[0] - ms) < Math.abs(a[0] - ms) ? b : a))]).filter(([, p]) => Math.abs(p[0] - ms) <= (to - from) / 100);
    tip.replaceChildren(el('div', { className: 'soft', textContent: when(ms) }), ...near.slice(0, 8).map(([i, p]) => el('div', null, el('i', { className: 'key ' + colour(i) }), el('b', { textContent: number(p[1]) }), p.length > 2 ? ` (${number(p[2])} – ${number(p[3])})` : '', one ? '' : ' ' + label(lines[i].device))));
    tip.hidden = false; const k = svg.clientWidth / W; tip.style.left = Math.max(0, Math.min(X * k + 10, svg.clientWidth - tip.offsetWidth - 4)) + 'px';
  };
  const away = () => { tip.hidden = true; hair.setAttribute('visibility', 'hidden'); };
  svg.addEventListener('pointermove', (e) => { const r = svg.getBoundingClientRect(), ms = from + (((e.clientX - r.left) * W / r.width - L) / (W - L - 8)) * (to - from); let a = 0, b = times.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (times[m] < ms) a = m; else b = m; } point(Math.abs(times[a] - ms) < Math.abs(times[b] - ms) ? a : b); });
  svg.addEventListener('pointerleave', away); svg.addEventListener('blur', away); svg.addEventListener('focus', () => { if (svg.matches(':focus-visible')) point(at); });
  svg.addEventListener('keydown', (e) => { const by = { ArrowLeft: -1, ArrowRight: 1, Home: -1e9, End: 1e9 }[e.key]; if (by) { e.preventDefault(); point(at + by); } });
  return el('div', { className: 'plot' }, el('h3', null, name, unit ? el('span', { className: 'soft', textContent: ` (${unit})` }) : '', one ? el('b', { className: 'now', textContent: number(lines[0].points.at(-1)[1]) }) : ''), el('div', { className: 'figure' }, svg, tip),
    !one && el('div', { className: 'legend' }, lines.map((l, i) => el('span', null, el('i', { className: 'key ' + colour(i) }), label(l.device), el('span', { className: 'soft', textContent: ' ' + number(l.points.at(-1)[1]) })))), one && steps && el('p', { className: 'note', textContent: t.mean }));
}
