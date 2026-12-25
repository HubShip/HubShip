// When would this Workflow have started, had it been here? Only its Trigger is tried, against what the place still
// remembers. Nothing is sent and nothing is written. It is for the moment before a Workflow is kept: "would this have
// rung last night, and how often?"
import { compare, dayStart, nextTime, seconds } from './flowdef.js';
import { beyond, due, fine, see, spanned, tick } from './judge.js';
import { meant } from './said.js';

export function wouldHave(p, def, days = 7) {
  const now = p.now(), from = now - days * 86400, w = { ...def.when, for: seconds(def.when.for) ?? 0, calm: seconds(def.when.calm) ?? 0 }, out = [];
  /** Follows one subject through its past: seen: [[when, is it so? (st) => boolean, value]]. The clock counts in between, too. */
  const follow = (who, seen) => {
    const st = fine(); let open = null, value;
    const say = (what, at) => { if (what === 'start') out.push(open = { at, who, value, over: null }); if (what === 'over' && open) { open.over = at; open = null; } };
    const until = (t) => { for (let d = due(w, st); d !== null && d <= t; d = due(w, st)) say(tick(w, st, d), d); };
    for (const [t, is, v] of seen) { until(t); value = v; for (const x of see(w, st, t, is(st))) say(x, t); }
    until(now);
  };
  const events = (q, ...a) => p.run(`SELECT at, device, type, data FROM event WHERE at > ? AND ${q} ORDER BY at`, from, ...a), ours = [...p.devices.values()].filter((d) => w.of !== undefined && meant(w.of, d)), name = (id) => p.devices.get(id)?.name ?? '?';
  if (w.point !== undefined) {
    for (const set of w.in ? [w.in] : new Set(ours.map((d) => p.where(d, w.point)))) {
      const last = new Map(), side = w.above !== undefined ? Math.max : Math.min;
      if (w.over) {
        // What a span of time held, at each value as it came: the span is walked along the values, a day more of them than is asked about.
        const today = w.over === 'today', len = today ? 86400 : seconds(w.over), all = p.values.points(set, w.point, from - len, now), seen = []; let a = 0;
        for (let i = 0; i < all.length; i++) {
          const t = all[i][0], since = today ? dayStart(p.zone, t) : t - len;
          while (all[a][0] < since) a++;
          const x = spanned(w.how, w.above !== undefined, all.slice(a, i + 1), since, today ? null : len / 2);
          if (t > from && x !== undefined) seen.push([t, (st) => beyond(w, st, x), x]);
        }
        follow(p.values.sets.get(set)?.name ?? '?', seen); continue;
      }
      follow(p.values.sets.get(set)?.name ?? '?', p.values.points(set, w.point, from, now).map(([t, v, src]) => { last.set(src, v); const x = side(...last.values()); return [t, (st) => beyond(w, st, x), x]; }));
    }
  } else if (w.state !== undefined) for (const d of ours) { const is = {}; follow(d.name, events("type = 'state' AND kind = 'place' AND device = ?", d.id).map((e) => { Object.assign(is, JSON.parse(e.data)); const v = is[w.state]; return [e.at, () => compare(w, v ?? undefined), v]; })); }
  else if (w.silent) for (const d of ours) follow(d.name, events("type IN ('silent', 'back') AND kind = 'place' AND device = ?", d.id).map((e) => [e.at, () => e.type === 'silent']));
  else if (w.event !== undefined && w.of !== undefined) { const ids = new Set(ours.map((d) => d.id)); for (const e of events("kind = 'device' AND type = ?", w.event)) if (ids.has(e.device)) out.push({ at: e.at, who: name(e.device), value: e.data === null ? undefined : JSON.parse(e.data), over: null }); }
  else if (w.every !== undefined || w.at !== undefined) for (let t = nextTime(def.when, p.zone, from, p.spot); t !== null && t <= now && out.length < 10_000; t = nextTime(def.when, p.zone, t, p.spot)) out.push({ at: t, over: null });
  else if (w.hand) return { cannot: 'a hand is not remembered' };
  else return { cannot: 'what comes from outside is not remembered' };
  out.sort((x, y) => y.at - x.at);
  return { days, count: out.length, starts: out.slice(0, 20) };
}
