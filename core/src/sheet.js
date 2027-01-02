// A table of what was collected: time goes down (hours, days, months), devices, tags or fields go across, and inside is the
// average, the highest, the lowest, the sum or the count. It is never kept: it is put together when somebody looks, from the
// records themselves. The console does it in the browser, out of what that holds already; a program, an AI and an Automation
// have it done here (reports.js). Both hand their parts to this one function, so that it is the same table everywhere.

/** steps: [[key, text], …] the lines, in order. parts: [key, device, field, how many, sum, lowest, highest], in any order.
 *  def: { across: 'device' | 'tag' | 'field', fields, how }, groups: { device: [tags] }, tags: those wanted, in order.
 *  → { columns: [{ device | tag, field, how }], rows: [[text, value, …]], all: [value, …] }   null where nothing came; all: the whole period. The lines begin with the first that has something. */
export function sheet({ across, fields, how }, steps, parts, groups = {}, tags = []) {
  const at = new Map(steps.map(([k], i) => [k, i])), cols = new Map(), end = steps.length; let first = end; // what was before anything came has no line
  const add = (i, whose, f, n, sum, lo, hi) => {
    const k = JSON.stringify([whose, f]); let c = cols.get(k); if (!c) cols.set(k, c = { whose, f, cells: [] });
    for (const j of [i, end]) { const s = c.cells[j]; if (!s) c.cells[j] = [n, sum, lo, hi]; else { s[0] += n; s[1] += sum; if (lo < s[2]) s[2] = lo; if (hi > s[3]) s[3] = hi; } }
  };
  for (const [k, device, f, n, sum, lo, hi] of parts) { const i = at.get(k); if (i === undefined || !fields.includes(f)) continue; if (i < first) first = i; if (across === 'tag') { for (const g of groups[device] ?? []) if (tags.includes(g)) add(i, g, f, n, sum, lo, hi); } else add(i, across === 'device' ? device : null, f, n, sum, lo, hi); }
  const place = (c) => (across === 'device' ? Number(String(c.whose ?? 'd0').slice(1)) : across === 'tag' ? tags.indexOf(c.whose) : 0), list = [...cols.values()].sort((a, b) => place(a) - place(b) || fields.indexOf(a.f) - fields.indexOf(b.f)), all = list.flatMap((c) => how.map((h) => [c, h]));
  const value = (s, h) => (!s ? (h === 'count' ? 0 : null) : h === 'count' ? s[0] : h === 'min' ? s[2] : h === 'max' ? s[3] : Number((h === 'sum' ? s[1] : s[1] / s[0]).toPrecision(12)));
  return { columns: all.map(([c, h]) => ({ ...(across === 'field' ? {} : { [across]: c.whose }), field: c.f, how: h })), rows: steps.slice(first).map(([, text], i) => [text, ...all.map(([c, h]) => value(c.cells[i + first], h))]), all: all.map(([c, h]) => value(c.cells[end], h)) };
}

/** What stands above each column. What is the same in all of them is left out. device, field, how: say a name for it. */
export function heads(columns, device, field, how) {
  const many = (k) => new Set(columns.map((x) => x[k])).size > 1;
  return columns.map((x) => { const on = 'device' in x || 'tag' in x; return [on && ('tag' in x ? x.tag : device(x.device)), (!on || many('field')) && field(x.field), many('how') && how(x.how)].filter(Boolean).join(' '); });
}
/** One line of a CSV. What a stranger sent must not become a formula in a spreadsheet. */
export function csvLine(list) {
  return list.map((v) => { let s = v === undefined || v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); if (typeof v === 'string' && /^[=+\-@\t]/.test(s) && Number.isNaN(Number(s))) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; }).join(',') + '\r\n';
}
