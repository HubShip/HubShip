// Tables for whoever has no browser to put them together in: a program, an AI, an Automation that keeps one (sheet.js).
//   { channel, rows: 'hour' | 'day' | 'month', across: 'device' | 'tag' | 'field', fields?, how?, of?, tags?, period }   fields, tags: left out: all
import { Bad } from './data.js';
import { csvLine, heads, sheet } from './sheet.js';
import { dayStart, period, PERIODS, show } from './time.js';
const HOUR = 3_600_000, DAY = 24 * HOUR, HOW = ['avg', 'max', 'min', 'sum', 'count'], plain = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

export class Reports {
  constructor(h) { this.h = h; }
  /** Says what is wrong with one that was written. named: with a period that has a name. */
  check({ channel, rows, across, fields, how, of, tags, period: p }, named = true) {
    const wrong = (why) => { throw new Bad(why); }, texts = (l) => l === undefined || (Array.isArray(l) && l.every((x) => typeof x === 'string' && x));
    if (!channel) wrong('choose a channel'); if (!['hour', 'day', 'month'].includes(rows)) wrong('a line of the table: hour, day or month'); if (!['device', 'tag', 'field'].includes(across)) wrong('across: device, tag or field');
    if (!texts(fields) || !texts(tags)) wrong('a list of names'); if (how !== undefined && (!Array.isArray(how) || !how.length || !how.every((x) => HOW.includes(x)))) wrong(`inside: ${HOW.join(', ')}`);
    if (named && !PERIODS.includes(p)) wrong(`a period: ${PERIODS.join(', ')}`); if (of !== undefined && of !== 'all' && typeof of !== 'string' && !(plain(of) && typeof of.tag === 'string')) wrong('of: a device, a tag, or all');
  }
  /** from, to: instead of the name of a period. devices: numbers, instead of "of". */
  make({ channel, rows, across, fields, how = ['avg'], of, tags, devices = null, from, to, period: p }, now = Date.now()) {
    const { h } = this, zone = h.zone, c = h.data.channel(channel), shown = h.data.shown(c).map((f) => f.name), only = fields?.length ? fields.filter((f) => shown.includes(f)) : shown;
    if (from === undefined) ({ from, to } = period(p, now, zone)); if (of !== undefined && of !== 'all') devices = h.devices.whom(of);
    const first = h.data.records.all(c.id, devices, from, to).next().value; if (first) from = Math.max(from, first.time); // a period that began long before anything came
    const days = [], steps = [], parts = new Map(), groups = {}, over = first ? Math.min(to, now + 1) : 0, text = (ms) => show(ms, zone).slice(0, { hour: 16, day: 10, month: 7 }[rows]).replace('T', ' ');
    for (let d = dayStart(from, zone); d < over; d = dayStart(d + 1.2 * DAY, zone)) {
      const t = text(d); if (rows !== 'month' || steps.at(-1)?.[1] !== t) if (rows !== 'hour') steps.push([d, t]); days.push([d, dayStart(d + 1.2 * DAY, zone), steps.at(-1)?.[0]]);
      if (rows === 'hour') for (let x = d; x < days.at(-1)[1] && x < over; x += HOUR) if (x + HOUR > from) steps.push([x, text(x)]);
    }
    let i = 0; for (const r of h.data.read(c, { from, to, devices })) {
      while (i < days.length && r.time >= days[i][1]) i++; if (i === days.length) break; const [d, , line] = days[i], k = rows === 'hour' ? d + Math.floor((r.time - d) / HOUR) * HOUR : line;
      for (const f of only) { const v0 = r.data[f], v = typeof v0 === 'boolean' ? Number(v0) : v0; if (typeof v !== 'number') continue; const n = `${k} ${r.device} ${f}`, s = parts.get(n); if (!s) parts.set(n, [k, h.devices.id(r.device), f, 1, v, v, v]); else { s[3]++; s[4] += v; if (v < s[5]) s[5] = v; if (v > s[6]) s[6] = v; } }
    }
    if (across === 'tag') for (const d of h.data.devicesIn(c.id)) groups[h.devices.id(d)] = h.devices.tags(d);
    return sheet({ across, fields: only, how }, steps, parts.values(), groups, tags?.length ? tags : [...new Set(Object.values(groups).flat())].sort());
  }
  csv(def, now) {
    const s = this.make(def, now), fields = this.h.data.fields(this.h.data.channel(def.channel)), d = this.h.devices;
    return '\uFEFF' + csvLine(['time', ...heads(s.columns, (id) => d.name(d.number(id)) ?? '–', (f) => fields.get(f)?.label || f, (k) => k)]) + s.rows.map(csvLine).join('');
  }
  /** For an Automation: the table of a period that is over, kept as a file. */
  async keep({ name, at, ...def }) {
    const { from, to } = period(def.period, at, this.h.zone), d = (ms) => show(ms, this.h.zone).slice(0, 10), [a, b] = [d(from), d(Math.min(to, at + 1) - 1)], file = `${name.replace(/[/\\]/g, '-')} ${a === b ? a : a.endsWith('-01') && a.slice(0, 7) === b.slice(0, 7) && d(to).endsWith('-01') ? a.slice(0, 7) : `${a}_${b}`}.csv`;
    await this.h.files.add(file, 'text/csv', new TextEncoder().encode(this.csv(def, at)), true); return file;
  }
}
