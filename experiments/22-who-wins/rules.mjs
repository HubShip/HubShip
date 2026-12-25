// What a device should be like, when more than one thing was said about it. A saying: { to, key, value, at, by }.
// to: 'all' | ['tag', …] (has them all) | 'device'. Three rules for which saying counts.
export const meant = (to, d) => to === 'all' || (Array.isArray(to) ? to.every((t) => d.tags.includes(t)) : to === d.name);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const HAND = 900;

/** The narrower wins; among groups, the order the owner gave the tags. (What checks 18 and 20 did.) */
export const narrower = {
  set(says, s) { return [...says.filter((x) => !(same(x.to, s.to) && x.key === s.key)), s]; },
  of(says, d, key, order) {
    const rank = (to) => (to === 'all' ? 0 : Array.isArray(to) ? to.length * 1000 + Math.max(...to.map((t) => order.indexOf(t))) : 1e9);
    return says.filter((x) => x.key === key && meant(x.to, d)).sort((a, b) => rank(a.to) - rank(b.to)).at(-1)?.value;
  },
};
/** What was said last wins. */
export const last = {
  set: narrower.set,
  of: (says, d, key) => says.filter((x) => x.key === key && meant(x.to, d)).sort((a, b) => a.at - b.at || a.n - b.n).at(-1)?.value,
};
/** What was said last wins, but it can be said "leave the exceptions", and a hand is not overruled by a Workflow at once:
 *  what is to stay is said again, right after. So there is still only one rule for reading. */
export const lastKeeping = {
  set(says, s, devices) {
    const before = says, out = narrower.set(says, s), again = [];
    for (const d of devices.filter((x) => meant(s.to, x))) {
      const was = before.filter((x) => x.key === s.key && meant(x.to, d)).sort((a, b) => a.at - b.at || a.n - b.n).at(-1);
      if (!was || same(was.to, s.to) || same(was.value, s.value)) continue;
      const byHand = s.by === 'flow' && before.some((x) => x.key === s.key && x.by === 'owner' && meant(x.to, d) && s.at - x.at < HAND);
      const narrow = s.keep && (!Array.isArray(was.to) || s.to === 'all' || was.to.length > s.to.length) && was.to !== 'all';
      if (narrow && !again.some((x) => same(x.to, was.to))) again.push({ ...was, at: s.at, n: s.n + 0.5 });
      else if (byHand) again.push({ to: d.name, key: s.key, value: was.value, by: 'owner', at: s.at, n: s.n + 0.5 });
    }
    return again.reduce((l, x) => narrower.set(l, x), out);
  },
  of: last.of,
};
