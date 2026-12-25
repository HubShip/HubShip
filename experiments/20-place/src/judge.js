// One alert's judgement (check 15 compared the ways). The state is a plain object, so it can be kept in a row and
// survive the Object's sleep. d: { above | below, back, hold, calm }. While waiting, the line itself counts; "back"
// is used only for deciding that it is over.
export const fine = () => ({ s: 'fine', over: false, since: 0 });
export function step(d, st, now) {
  if (st.s === 'waiting' && now - st.since >= (d.hold ?? 0)) { st.s = 'on'; return 'alert'; }
  if (st.s === 'ending' && now - st.since >= (d.calm ?? 0)) { st.s = 'fine'; return 'over'; }
  return null;
}
export function value(d, st, now, v) {
  const first = step(d, st, now), b = st.s === 'on' || st.s === 'ending' ? d.back ?? 0 : 0;
  const is = d.above !== undefined ? v > d.above - (st.over ? b : 0) : v < d.below + (st.over ? b : 0);
  if (is !== st.over) {
    st.over = is;
    if (is) { if (st.s === 'fine') { st.s = 'waiting'; st.since = now; } else st.s = 'on'; }
    else if (st.s === 'waiting') st.s = 'fine'; else { st.s = 'ending'; st.since = now; }
  }
  return [first, step(d, st, now)].filter(Boolean);
}
export const due = (d, st) => (st.s === 'waiting' ? st.since + (d.hold ?? 0) : st.s === 'ending' ? st.since + (d.calm ?? 0) : null);
