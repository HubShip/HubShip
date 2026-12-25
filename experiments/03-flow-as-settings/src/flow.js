// A flow is settings, not code: a list of steps built from four parts.
//   wait   - until an event arrives or a time limit passes. Each of the two says whether to go on or to stop.
//   check  - go on only if the thing's state has this value
//   send   - tell someone (the owner, a device). Tried again when it fails.
//   branch - take one of two lists of steps, by the thing's state
// Both ways of running a flow (inside the object, or with Cloudflare Workflows) read the same settings through these helpers.

export const RETRY = { limit: 3, delayMs: 1000 };

export function ms(text) {
  const m = /^(\d+)(s|m|h|d)$/.exec(text);
  if (!m) throw new Error(`bad duration: ${text}`);
  return Number(m[1]) * { s: 1e3, m: 6e4, h: 36e5, d: 864e5 }[m[2]];
}

export const kindOf = (step) => Object.keys(step)[0];

// A position is a path into the settings: [3] is the fourth step, [4, 'then', 0] the first step inside a branch.
// The path is also the step's name, so the same step has the same name every time the flow runs.
export const nameOf = (pos, step) => `${pos.join('.')}:${kindOf(step)}`;

function listAt(flow, pos) {
  let list = flow.steps;
  for (let i = 0; i + 2 < pos.length; i += 2) list = list[pos[i]].branch[pos[i + 1]];
  return list;
}

export const stepAt = (flow, pos) => listAt(flow, pos)[pos.at(-1)];

/** The position after the step at "pos", or null when the flow is over. */
export function after(flow, pos) {
  const p = [...pos];
  for (;;) {
    p[p.length - 1]++;
    if (p.at(-1) < listAt(flow, p).length) return p;
    if (p.length === 1) return null;
    p.splice(-2); // the end of a branch: back to the branch step, then past it
  }
}
