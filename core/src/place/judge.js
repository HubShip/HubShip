// Something that lasts: a value beyond its line, a State that is so, a silence. It counts only after it has lasted
// ("for"), and it is over only after it has been well for a while ("calm"). What is kept is a small plain object, so
// that it can lie in a row and go on after the Object's sleep. Checks 15 and 20 tell why it is this and not less.
export const fine = () => ({ s: 'fine', is: false, since: 0 });
/** The clock alone: has it lasted long enough? d: { for, calm } in seconds. Returns 'start', 'over' or null. */
export function tick(d, st, now) {
  if (st.s === 'waiting' && now - st.since >= (d.for ?? 0)) { st.s = 'on'; return 'start'; }
  if (st.s === 'ending' && now - st.since >= (d.calm ?? 0)) { st.s = 'fine'; return 'over'; }
  return null;
}
/** What was just seen: is it so, or not? Returns what follows, in order (mostly nothing). */
export function see(d, st, now, is) {
  const first = tick(d, st, now);
  if (is !== st.is) {
    st.is = is;
    if (is) { if (st.s === 'fine') { st.s = 'waiting'; st.since = now; } else st.s = 'on'; }
    else if (st.s === 'waiting') st.s = 'fine'; else { st.s = 'ending'; st.since = now; }
  }
  return [first, tick(d, st, now)].filter(Boolean);
}
/** Beyond the line? "back" is how far it has to come back; it is used only for deciding that it is over. */
export function beyond(d, st, v) {
  const b = (st.s === 'on' || st.s === 'ending') && st.is ? d.back ?? 0 : 0;
  return d.above !== undefined ? v > d.above - b : v < d.below + b;
}
/** What a span of time holds of one value. pts: [[time, value, device]], in order. "mean" and "sum" take all of them
 *  together. "rise" (the last less the first) and "spread" (the highest less the lowest) are taken device by device,
 *  and of those the one furthest on the side that is asked about counts; a device says nothing about a span of which
 *  it has seen less than half (since: where the span begins, half: half its length, or null for "today"). */
export function spanned(how, above, pts, since, half) {
  if (!pts.length) return undefined;
  const round = (v) => Number(v.toPrecision(12));
  if (how !== 'rise' && how !== 'spread') { const s = pts.reduce((x, p) => x + p[1], 0); return round(how === 'sum' ? s : s / pts.length); }
  // A difference is as fine as what it was taken from: 12345680.1 - 12345679.2 is 0.9, not 0.900000000373.
  const top = Math.max(...pts.map((p) => Math.abs(p[1]))), fine = (v) => Number(v.toFixed(Math.min(20, Math.max(0, 11 - Math.floor(Math.log10(top || 1))))));
  const by = new Map(); for (const p of pts) (by.get(p[2]) ?? by.set(p[2], []).get(p[2])).push(p);
  const each = [...by.values()].filter((l) => l.length > 1 && (half === null || l[0][0] <= since + half)).map((l) => (how === 'rise' ? l.at(-1)[1] - l[0][1] : Math.max(...l.map((p) => p[1])) - Math.min(...l.map((p) => p[1]))));
  return each.length ? fine(above ? Math.max(...each) : Math.min(...each)) : undefined;
}
export const due = (d, st) => (st.s === 'waiting' ? st.since + (d.for ?? 0) : st.s === 'ending' ? st.since + (d.calm ?? 0) : null);
