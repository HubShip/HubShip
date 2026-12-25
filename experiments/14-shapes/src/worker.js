// Plays one day of one of the five uses (home, field, mountain, shops, factory) in one shape, and answers with
// what it cost and whether everything that should happen did.
import { Cell, count, homeOf, sim } from './hub.js';
import { PLAYS } from './plays.js';
export { Cell };

export default {
  async fetch(request, env) {
    const url = new URL(request.url), q = (k) => url.searchParams.get(k);
    if (!PLAYS[q('play')]) return Response.json({ ok: true });
    const start = Math.floor(Date.UTC(2027, 5, 1) / 1000);
    Object.assign(sim, { now: start, shape: q('shape'), run: `${q('play')}-${q('shape')}-${q('size') ?? ''}`, due: new Map(), n: {}, notes: [], screens: new Map(), mem: new Map(), serial: 0 });

    const cell = (home) => env.CELL.getByName(home);
    // From outside: every request to an Object is one request.
    const ask = async (kind, id, method, ...args) => { count('calls'); return (await cell(homeOf(kind, id)).call([[kind, id, method, args]]))[0]; };
    const hub = {
      start, sim, ask,
      /** Moves the clock, ringing every alarm on the way. */
      async until(t) {
        for (;;) {
          let name = null, at = Infinity;
          for (const [n, d] of sim.due) if (d < at) { name = n; at = d; }
          if (at > t) break;
          sim.now = Math.max(sim.now, at); count('alarms');
          await cell(name).tick();
        }
        sim.now = t;
      },
      join: (id, tags, about = {}) => ask('group', 'g', 'join', id, tags, about),
      /** Over an open connection: 20 messages count as one request. The entrance is not involved. */
      async say(id, msg) { count('messages'); return (await cell(homeOf('device', id)).call([['device', id, 'message', [msg, true]]]))[0]; },
      /** The same for what many say in the same minute. Handed over together, to be quick; counted one by one. */
      async sayAll(list) {
        count('messages', list.length);
        const byHome = new Map();
        for (const [id, msg] of list) { const h = homeOf('device', id); byHome.set(h, [...(byHome.get(h) ?? []), ['device', id, 'message', [msg, true]]]); }
        await Promise.all([...byHome].map(([h, work]) => cell(h).call(work)));
      },
      /** One HTTPS request: the Worker's request, and the Object's. */
      async post(id, msg) { count('posts'); return ask('device', id, 'message', msg, false); },
      screen: (id) => sim.screens.get(id) ?? {},
      setupDone() { hub.setup = { ...sim.n }; sim.n = {}; },
      notes: () => sim.notes.map(([t, text, who]) => `${new Date(t * 1000).toISOString().slice(11, 16)} ${text}${who ? ` (${who})` : ''}`),
    };
    const checks = {};
    const t0 = Date.now();
    await PLAYS[q('play')](hub, (what, ok, seen) => { checks[what] = ok ? true : (seen ?? false); }, Number(q('size') ?? 0));
    const n = hub.day ?? sim.n, times = 24 / (hub.hours ?? 24), get = (k) => (n[k] ?? 0) * times;
    return Response.json({
      play: q('play'), shape: q('shape'), checks, notes: hub.notes(), n, setup: hub.setup, look: hub.look, hours: hub.hours ?? 24,
      day: {
        worker: get('posts'),
        object: Math.round(get('calls') + get('alarms') + get('messages') / 20),
        between: Math.round(get('calls') - get('posts')), alarms: Math.round(get('alarms')), messages: Math.round(get('messages')),
        written: Math.round(get('written') + get('alarmset')), read: Math.round(get('read')),
      },
      objects: new Set([...sim.mem.keys()].map((k) => k.split('|')[0])).size, ms: Date.now() - t0,
    });
  },
};
