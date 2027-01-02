// A log as numbers, in the browser and for the API: the bytes become columns, and the columns a graph that stays light with hundreds of
// thousands of points: of what falls on one dot of the screen, only the lowest and the highest are drawn.
/** Columns that grow: take(bytes) adds what came (the whole rows of it; the rest waits for more). */
export function columns(l) {
  const wide = l.fields.length, size = { i16: 2, f32: 4 }[l.form], c = { n: 0, x: new Float64Array(1024), y: l.fields.map(() => new (size ? Float32Array : Float64Array)(1024)) }; let rest = new Uint8Array(0);
  const more = (n) => { let to = c.x.length; if (c.n + n <= to) return; while (to < c.n + n) to *= 2; const grown = (a) => { const b = new a.constructor(to); b.set(a.subarray(0, c.n)); return b; }; c.x = grown(c.x); c.y = c.y.map(grown); };
  /** From the smallest index to the largest, for the graph: those with the same one stay in the order in which they came. */
  c.order = () => {
    let i = 1; while (i < c.n && c.x[i] >= c.x[i - 1]) i++; if (i >= c.n) return c;
    const o = Array.from({ length: c.n }, (_, k) => k).sort((a, b) => c.x[a] - c.x[b]), put = (a) => { const was = a.slice(0, c.n); for (let k = 0; k < c.n; k++) a[k] = was[o[k]]; }; put(c.x); c.y.forEach(put); return c;
  };
  /** The rows that are in it now, as lines of a CSV. */
  c.csv = () => { let s = ''; for (let i = 0; i < c.n; i++) { s += c.x[i]; for (const y of c.y) s += ',' + (y[i] === y[i] ? Number(y[i].toPrecision(size ? 7 : 15)) : ''); s += '\r\n'; } return s; };
  c.take = (bytes) => {
    const all = new Uint8Array(rest.length + bytes.length); all.set(rest); all.set(bytes, rest.length);
    if (size) {
      const row = 4 + size * wide, n = Math.floor(all.length / row), v = new DataView(all.buffer); more(n);
      for (let i = 0, p = 0; i < n; i++) { c.x[c.n] = v.getUint32(p, true); p += 4; for (let k = 0; k < wide; k++, p += size) c.y[k][c.n] = (size === 2 ? v.getInt16(p, true) : v.getFloat32(p, true)) * (l.fields[k].scale ?? 1); c.n++; }
      rest = all.slice(n * row);
    } else {
      const end = all.lastIndexOf(10) + 1, lines = new TextDecoder().decode(all.subarray(0, end)).split('\n'); lines.pop(); more(lines.length);
      for (const s of lines) { const v = s.split(','); c.x[c.n] = Number(v[0]); for (let k = 0; k < wide; k++) c.y[k][c.n] = v[k + 1].trim() === '' ? NaN : Number(v[k + 1]) * (l.fields[k].scale ?? 1); c.n++; }
      rest = all.slice(end);
    }
    return c;
  };
  return c;
}
/** One graph: lines (those of one unit) over the numbers of the log itself. pick(from, to): called when a part was marked. */
export function trace({ el, lang }, { x: xs, n, lines, from, to, unit, xUnit, pick }) {
  const W = Math.max(280, Math.min(1184, innerWidth) - 75), H = 230, L = 56, R = 10, B = 24, NS = 'http://www.w3.org/2000/svg', one = lines.length === 1;
  const s = (tag, props, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(props)) e.setAttribute(k, v); e.append(...kids); return e; };
  const colour = (i) => (i < 4 ? 's' + i : 'other'), of_ = (v) => number(v, 15) + (xUnit ? ' ' + xUnit : ''), nice = (v) => { const ten = 10 ** Math.floor(Math.log10(v)); return [1, 2, 2.5, 5, 10].map((k) => k * ten).find((k) => k >= v * 0.999); }, number = (v, d = 6) => Number(v.toPrecision(d)).toLocaleString(lang, { maximumFractionDigits: 9 });
  const find = (v) => { let a = 0, b = n; while (a < b) { const m = (a + b) >> 1; if (xs[m] < v) a = m + 1; else b = m; } return a; }, past = (v) => { let a = 0, b = n; while (a < b) { const m = (a + b) >> 1; if (xs[m] <= v) a = m + 1; else b = m; } return a; }; // the first one that is not before v, and the first one after it
  if (!(to > from)) to = from + 1;
  const a = Math.max(0, find(from) - 1), b = Math.min(n, past(to) + 1), wide = W - L - R, X = (v) => L + ((v - from) / (to - from)) * wide;
  // For each line: the lowest and the highest of each dot, in the order in which they came.
  let lo = Infinity, hi = -Infinity; const inside = (i) => xs[i] >= from && xs[i] <= to;
  const paths = lines.map(({ y }) => {
    const out = []; if (b - a <= wide * 2) { for (let i = a; i < b; i++) { out.push(i); const v = y[i]; if (inside(i)) { if (v < lo) lo = v; if (v > hi) hi = v; } } return out; }
    let dot = null, low = -1, high = -1; const put = () => { if (low < 0) return; out.push(Math.min(low, high)); if (low !== high) out.push(Math.max(low, high)); };
    for (let i = a; i < b; i++) { const v = y[i]; if (v !== v) continue; const d = Math.floor(X(xs[i])); if (d !== dot) { put(); dot = d; low = high = i; } else { if (v < y[low]) low = i; if (v > y[high]) high = i; } if (v < lo) lo = v; if (v > hi) hi = v; }
    put(); return out;
  });
  if (lo > hi) { lo = 0; hi = 1; } if (lo === hi) { const d = Math.abs(lo) * 0.05 || 1; lo -= d; hi += d; }
  const step = nice((hi - lo) / 4); lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
  const Y = (v) => H - B - ((v - lo) / (hi - lo)) * (H - B - 10), svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'graph', role: 'img', tabindex: 0, 'aria-label': lines.map((l) => l.name).join(', ') }), hold = 'c' + Math.random().toString(36).slice(2);
  svg.append(s('clipPath', { id: hold }, s('rect', { x: L, y: 0, width: wide, height: H - B + 2 })));
  for (let v = lo; v <= hi + step / 2; v += step) svg.append(s('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), class: 'grid' }), s('text', { x: L - 6, y: Y(v) + 4, 'text-anchor': 'end' }, number(Math.abs(v) < step / 1e6 ? 0 : v)));
  const gap = nice((to - from) / Math.max(2, Math.floor(wide / Math.max(110, 8 * of_(to).length + 20)))); for (let v = Math.ceil(from / gap) * gap; v <= to + gap / 1e6; v += gap) svg.append(s('text', { x: X(v), y: H - 5, 'text-anchor': X(v) < L + 20 ? 'start' : X(v) > W - R - 30 ? 'end' : 'middle' }, of_(v)));
  paths.forEach((l, i) => { let d = '', pen = false; for (const k of l) { const v = lines[i].y[k]; if (v !== v) { pen = false; continue; } const p = X(xs[k]).toFixed(1) + ' ' + Y(v).toFixed(1); d += pen ? 'L' + p : 'M' + p + 'h0'; pen = true; } svg.append(s('path', { d, class: 'line thin ' + colour(i), 'clip-path': `url(#${hold})` })); });
  const mark = s('rect', { y: 10, height: H - B - 10, class: 'mark', visibility: 'hidden' }), hair = s('line', { y1: 10, y2: H - B, class: 'hair', visibility: 'hidden' }), tip = el('div', { className: 'tip', hidden: true }); svg.append(mark, hair);
  let down = null, at = Math.max(a, b - 1); const of = (e) => { const r = svg.getBoundingClientRect(); return Math.min(to, Math.max(from, from + (((e.clientX - r.left) * W / r.width - L) / wide) * (to - from))); };
  const point = (i) => { if (!n) return; at = Math.max(0, Math.min(n - 1, i)); const p = X(xs[at]); for (const k of ['x1', 'x2']) hair.setAttribute(k, p); hair.setAttribute('visibility', 'visible'); tip.replaceChildren(el('div', { className: 'soft', textContent: of_(xs[at]) }), ...lines.slice(0, 8).map((l, k) => el('div', null, el('i', { className: 'key ' + colour(k) }), el('b', { textContent: l.y[at] === l.y[at] ? number(l.y[at]) + (unit ? ' ' + unit : '') : '–' }), one ? '' : ' ' + l.name))); tip.hidden = false; tip.style.left = Math.max(0, Math.min(p * svg.clientWidth / W + 10, svg.clientWidth - tip.offsetWidth - 4)) + 'px'; };
  const away = () => { tip.hidden = true; hair.setAttribute('visibility', 'hidden'); };
  svg.addEventListener('pointerdown', (e) => { down = of(e); try { svg.setPointerCapture(e.pointerId); } catch { /* not a real one */ } });
  svg.addEventListener('pointermove', (e) => { const v = of(e), i = find(v), k = i > 0 && (i >= n || v - xs[i - 1] < xs[i] - v) ? i - 1 : i; point(k); if (down === null) return; const p = X(Math.min(down, v)); mark.setAttribute('x', p); mark.setAttribute('width', Math.max(0, X(Math.max(down, v)) - p)); mark.setAttribute('visibility', 'visible'); });
  svg.addEventListener('pointerup', (e) => { const v = of(e), d = down; down = null; mark.setAttribute('visibility', 'hidden'); if (d !== null && Math.abs(X(v) - X(d)) > 6) pick(Math.min(d, v), Math.max(d, v)); }); svg.addEventListener('pointercancel', () => { down = null; mark.setAttribute('visibility', 'hidden'); });
  svg.addEventListener('pointerleave', away); svg.addEventListener('blur', away); svg.addEventListener('focus', () => { if (svg.matches(':focus-visible')) point(at); });
  svg.addEventListener('keydown', (e) => { const by = { ArrowLeft: -1, ArrowRight: 1, Home: -1e9, End: 1e9 }[e.key]; if (by) { e.preventDefault(); point(at + by); } });
  return el('div', { className: 'plot' }, el('h3', null, one ? lines[0].name : lines.map((l, i) => el('span', null, el('i', { className: 'key ' + colour(i) }), l.name)), unit ? el('span', { className: 'soft', textContent: ` (${unit})` }) : ''), el('div', { className: 'figure' }, svg, tip));
}
