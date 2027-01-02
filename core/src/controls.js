// What can be moved, and how: so that the console can show a switch, a slider or a button instead of names and values. The
// device says it itself, a person can write it too, and for the same name what the person wrote counts (null: not shown).
// Nothing depends on it: whatever is not described is moved by its name and value as ever.
//   { settings: { light: { type: 'switch' }, level: { type: 'number', min: 0, max: 100 }, mode: { type: 'choice', values: ['auto', 'cool'] } },
//     commands: { beep: {}, turn: { args: { to: { type: 'number', min: 0, max: 180 } } } } }
//   with each: label, confirm (ask before). switch: on, off (what is sent; else "on" and "off"). number: step, unit. Else type: 'text'
// On the dashboard such a part is a card: { control: { to, kind: 'settings' | 'commands', name } }. Who may move, moves it through that card.
import { Bad } from './data.js';
const plain = (x) => x !== null && typeof x === 'object' && !Array.isArray(x), simple = (v) => ['string', 'number', 'boolean'].includes(typeof v), KINDS = ['settings', 'commands'];
/** One of them as it is understood. What is not known in it is left out; null: it says nothing that can be shown. */
function part(x, command) {
  if (!plain(x)) return null; const out = {}, take = (k, ok) => { if (x[k] !== undefined && x[k] !== null && ok(x[k])) out[k] = x[k]; }, text = (v) => typeof v === 'string' && v !== '', number = Number.isFinite;
  if (!command) {
    const type = x.type ?? (Array.isArray(x.values) ? 'choice' : number(x.min) || number(x.max) ? 'number' : 'text'); if (!['switch', 'number', 'choice', 'text'].includes(type)) return null; out.type = type;
    if (type === 'switch') for (const k of ['on', 'off']) take(k, simple);
    if (type === 'number') { for (const k of ['min', 'max']) take(k, number); take('step', (v) => number(v) && v > 0); take('unit', text); if (out.min >= out.max) return null; }
    if (type === 'choice') { if (!Array.isArray(x.values) || !x.values.length || !x.values.every(simple)) return null; out.values = x.values; }
  } else if (plain(x.args)) { const args = Object.fromEntries(Object.entries(x.args).map(([k, v]) => [k, part(v)]).filter(([, v]) => v)); if (Object.keys(args).length) out.args = args; }
  take('label', text); take('confirm', (v) => v === true); return out;
}
/** strict: a person wrote it, who is told what is wrong. From a device, what cannot be read is passed over. */
export function understood(x, strict = false) {
  const no = (why) => { throw new Bad(why); }, out = {}; if (!plain(x)) no('controls: { settings: { … }, commands: { … } }');
  for (const k of KINDS) { const l = {}; for (const [name, y] of Object.entries(x[k] ?? {})) { if (strict && y === null) { l[name] = null; continue; } const p = part(y, k === 'commands'); if (p && name) l[name] = p; else if (strict) no(`${name}: a switch, a number (min below max), a choice with its values, or a text`); } out[k] = l; }
  return out;
}
const fitsIn = (p, v) => (p.type === 'switch' ? [p.on ?? 'on', p.off ?? 'off'].includes(v) : p.type === 'number' ? Number.isFinite(v) && v >= (p.min ?? -Infinity) && v <= (p.max ?? Infinity) : p.type === 'choice' ? p.values.includes(v) : typeof v === 'string');

export class Controls {
  constructor(h) { this.h = h; }
  /** What a device can do: { settings, commands }, with "own" where a person wrote it. d: its row. */
  of(d, all = false) {
    const said = JSON.parse(d.controls ?? '{}'), own = JSON.parse(d.panel ?? '{}');
    return Object.fromEntries(KINDS.map((k) => [k, Object.fromEntries([...Object.entries(said[k] ?? {}).filter(([n]) => !(n in (own[k] ?? {}))), ...Object.entries(own[k] ?? {}).filter(([, p]) => all || p).map(([n, p]) => [n, all ? { ...(p ?? { hidden: true }), own: true } : p])])]));
  }
  /** The device said what it can do. */
  said(n, x) { const text = JSON.stringify(understood(x)); if (this.h.one('SELECT controls FROM device WHERE id = ?', n)?.controls === text) return; this.h.run('UPDATE device SET controls = ? WHERE id = ?', text, n); this.h.tell({ device: this.h.devices.id(n) }); }

  // ---- on the dashboard ----
  check({ to, kind, name }) { if (!KINDS.includes(kind) || typeof name !== 'string' || !name || (typeof to !== 'string' && !(plain(to) && typeof to.tag === 'string'))) throw new Bad('a control: to, kind and name'); return { to, kind, name }; }
  #about({ to, kind, name }) { // of all devices it is for, the first that knows it says how
    let l = []; try { l = this.h.devices.whom(to); } catch { /* it was deleted */ } let part = null;
    for (const n of l) { part = this.of(this.h.one('SELECT controls, panel FROM device WHERE id = ?', n) ?? {})[kind][name] ?? null; if (part) break; } return { list: l, part };
  }
  /** A card as it is shown: how it is moved, how it should be, and whether the devices say that it is so. */
  shown(card) {
    const { kind, name, to } = card.control, { list, part } = this.#about(card.control), { h } = this, same = (a, b) => JSON.stringify(a) === JSON.stringify(b), out = { ...card, part, whose: typeof to === 'string' ? h.devices.name(h.devices.number(to)) ?? to : to.tag, many: list.length };
    if (kind === 'commands') { const last = list.map((n) => h.one('SELECT * FROM command WHERE device = ? AND name = ? ORDER BY id DESC LIMIT 1', n, name)).filter(Boolean), at = Math.max(0, ...last.map((c) => c.created)); return { ...out, last: at ? { at, left: Math.max(0, ...last.map((c) => c.expires - Date.now())), results: last.filter((c) => c.created >= at - 1000).map(h.devices.result) } : null }; }
    const all = list.map((n) => { const s = h.one('SELECT settings, state FROM session WHERE device = ?', n); return [JSON.parse(s?.settings ?? '{}')[name], JSON.parse(s?.state ?? '{}')[name]]; }), values = all.map((x) => x[0]), one = values.every((v) => same(v, values[0]));
    return { ...out, value: one ? values[0] ?? null : null, mixed: !one, waiting: all.filter(([v, is]) => v !== undefined && is !== undefined && !same(v, is)).length };
  }
  /** Somebody moved it there: { value }, or { args } for a Command. */
  move(card, body, by) {
    const { kind, name } = card.control, { list, part } = this.#about(card.control); if (!list.length || !part) throw new Bad('there is nothing to move', 404);
    if (kind === 'settings') { if (!fitsIn(part, body.value)) throw new Bad('not a value for this'); return { changed: this.h.devices.set(list, { [name]: body.value }, { by }) }; }
    const args = {}; for (const [k, p] of Object.entries(part.args ?? {})) { const v = body.args?.[k]; if (v === undefined) continue; if (!fitsIn(p, v)) throw new Bad(`${k}: not a value for this`); args[k] = v; }
    return { ids: this.h.devices.command(list, { name, args }, { by }) };
  }
}
