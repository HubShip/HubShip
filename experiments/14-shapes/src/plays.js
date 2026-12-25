// One day of each of the five uses. Times are seconds from midnight. Every play ends with checks: the same ones,
// whatever the shape.
const H = 3600, M = 60;
const wave = (t, mid, swing) => Math.round((mid + swing * Math.sin(t / 5400) + ((t * 7919) % 100) / 200) * 100) / 100;
/** Runs through the day in steps; at(t) says what happens. Set-up requests are kept apart from the day's. */
async function day(hub, step, at, from = 0, to = 24 * H) { for (let t = from; t < to; t += step) { await hub.until(hub.start + t); await at(t, hub.start + t); } await hub.until(hub.start + to); }

export const PLAYS = {
  // No values need to be kept to be useful: a remote control works by the clock. Next to it a door and two rooms.
  async home(hub, check) {
    await hub.join('remote', ['living'], {});
    await hub.join('lamp1', ['light'], {}); await hub.join('lamp2', ['light'], {});
    await hub.join('door', [], { silence: 900 });
    await hub.join('button', [], {});
    for (const r of ['room1', 'room2']) await hub.join(r, ['sensor'], { silence: 900, routes: { temp: `temp-${r}` } });
    await hub.ask('rule', 'morning', 'setup', { when: { daily: 7 * H }, then: [{ command: 'ir', args: 'heater on', to: 'remote' }] });
    await hub.ask('rule', 'night', 'setup', { when: { daily: 22 * H }, then: [{ command: 'ir', args: 'heater off', to: 'remote' }, { desire: { power: 'off' }, to: '#light' }] });
    await hub.ask('rule', 'door', 'setup', { when: { devices: 'door', on: 'open' }, then: [{ notify: 'the door opened' }] });
    await hub.ask('rule', 'press', 'setup', { when: { devices: 'button', on: 'press' }, then: [{ desire: { power: 'on' }, to: '#light' }] });
    await hub.ask('rule', 'gone', 'setup', { when: { devices: '#sensor', on: 'silent,back' }, then: [{ notify: 'a sensor went silent' }], after: [{ notify: 'it is back' }] });
    for (const d of ['remote', 'lamp1', 'lamp2', 'button']) await hub.say(d, {});
    hub.setupDone();
    const got = [];
    await day(hub, M, async (t, now) => {
      for (const r of ['room1', 'room2']) if (r === 'room1' || t < 12 * H || t > 13 * H) await hub.say(r, { points: [[now, 'temp', wave(now, 21, 3)]] });
      if (t % (5 * M) === 0) await hub.say('door', { events: t === 9 * H ? ['open'] : [] });
      if (t === 18 * H) await hub.say('button', { events: ['press'] });
      if (t === 18 * H + M) got.push(hub.screen('lamp1').desired?.power, hub.screen('lamp2').desired?.power);
      if (t === 7 * H + M) got.push(hub.screen('remote').command?.args);
    });
    check('the clock worked the remote', got[0] === 'heater on', got);
    check('the button lit both lamps', got[1] === 'on' && got[2] === 'on', got);
    check('at night all is off', hub.screen('remote').command.args === 'heater off' && hub.screen('lamp2').desired.power === 'off');
    check('told of the door, the silence, and the return', hub.sim.notes.length === 3, hub.notes());
    const kept = await hub.ask('store', 'temp-room1', 'read', hub.start, hub.start + 24 * H);
    check('every value is there', kept.length === 1440, kept.length);
  },

  // Batteries: every sensor wakes each 10 minutes, posts, and sleeps. One breaks and is replaced.
  async field(hub, check) {
    const spots = [1, 2, 3].flatMap((house) => [1, 2, 3, 4].map((n) => [house, n]));
    for (const [h, n] of spots) await hub.join(`s${h}${n}`, [`house${h}`, 'sensor'], { silence: 45 * M, routes: { temp: `temp-house${h}`, soil: `soil-${h}-${n}` } });
    for (const h of [1, 2, 3]) {
      await hub.join(`fan${h}`, [`house${h}`], {}); await hub.say(`fan${h}`, {});
      await hub.ask('rule', `hot${h}`, 'setup', { when: { stores: [`temp-house${h}`], above: 32, back: 1 }, hold: 5 * M, then: [{ desire: { fan: 'on' }, to: `fan${h}` }, { notify: `house ${h} is hot` }], after: [{ desire: { fan: 'off' }, to: `fan${h}` }, { notify: `house ${h} is fine again` }] });
    }
    await hub.ask('rule', 'gone', 'setup', { when: { devices: '#sensor', on: 'silent,back' }, then: [{ notify: 'a sensor went silent' }] });
    hub.setupDone();
    let fan;
    await day(hub, 10 * M, async (t, now) => {
      if (t === 10 * H) await hub.join('new23', ['house2', 'sensor'], { silence: 45 * M, routes: { temp: 'temp-house2', soil: 'soil-2-3' } });
      for (const [h, n] of spots) {
        const id = h === 2 && n === 3 ? (t < 8 * H ? 's23' : t >= 10 * H ? 'new23' : null) : `s${h}${n}`;
        const temp = h === 1 && t >= 12 * H && t < 14 * H ? 35 : wave(now + n, 24, 4);
        if (id) await hub.post(id, { points: [[now, 'temp', temp], [now, 'soil', wave(now * n, 40, 8)]] });
      }
      if (t === 12 * H + 20 * M) fan = hub.screen('fan1').desired?.fan;
    });
    check('the fan ran while it was hot, and stopped', fan === 'on' && hub.screen('fan1').desired.fan === 'off', fan);
    check('told: silent, hot, fine again, and no more', hub.sim.notes.length === 3, hub.notes());
    const soil = await hub.ask('store', 'soil-2-3', 'read', hub.start, hub.start + 24 * H);
    check('the record of the place goes on with the new sensor', new Set(soil.map((p) => p[2])).size === 2 && soil.length === 144 - 12, soil.length);
    const house = await hub.ask('store', 'temp-house1', 'read', hub.start, hub.start + 24 * H);
    check('four sensors in one record', house.length === 4 * 144, house.length);
  },

  // Out of reach most of the time. A relay comes by every 6 hours with what six children measured, sometimes twice.
  async mountain(hub, check) {
    await hub.join('relay', [], { silence: 8 * H });
    for (let i = 1; i <= 6; i++) await hub.join(`c${i}`, ['child'], { routes: { rain: `rain-${i}` } });
    hub.setupDone();
    const batch = (from, to) => Object.fromEntries([1, 2, 3, 4, 5, 6].map((i) => [`c${i}`, { points: Array.from({ length: (to - from) / (10 * M) }, (_, k) => [from + k * 10 * M, 'rain', (k * i) % 7]) }]));
    await day(hub, 6 * H, async (t, now) => {
      await hub.post('relay', { from: batch(now - 6 * H, now) });
      if (t === 12 * H) await hub.post('relay', { from: batch(now - 6 * H, now) }); // the answer was lost: sent again
      if (t === 18 * H) await hub.post('relay', { from: batch(now - 20 * 24 * H, now - 19 * 24 * H) }); // an old card, found again
    });
    const got = await hub.ask('store', 'rain-3', 'read', hub.start - 6 * H, hub.start + 18 * H);
    check('a day of values at the times they were measured, none twice', got.length === 144 && got.every(([t], i) => t === hub.start - 6 * H + i * 600), got.length);
    const old = await hub.ask('store', 'rain-3', 'read', hub.start - 21 * 24 * H, hub.start - 18 * 24 * H);
    check('and the day of three weeks ago', old.length === 144, old.length);
  },

  // Five shops: two fridges, a counter and a screen each. The head office changes all screens at once.
  // Six hours only, from 10 to 16: that is when things happen.
  async shops(hub, check) {
    const shops = [1, 2, 3, 4, 5];
    await hub.ask('group', 'g', 'desire', '#screen', { picture: 'spring' });
    for (const s of shops) {
      for (const f of [1, 2]) await hub.join(`fridge${s}${f}`, [`shop${s}`, 'fridge'], { silence: 900, routes: { temp: `fridge-${s}-${f}` } });
      await hub.join(`counter${s}`, [`shop${s}`], { silence: 900, routes: { guests: `guests-${s}` } });
      if (s < 5) { await hub.join(`screen${s}`, [`shop${s}`, 'screen'], {}); await hub.say(`screen${s}`, { state: { picture: 'spring' } }); }
    }
    await hub.ask('rule', 'warm', 'setup', { when: { stores: shops.flatMap((s) => [`fridge-${s}-1`, `fridge-${s}-2`]), above: 8, back: 1 }, hold: 10 * M, then: [{ notify: 'a fridge is warm' }], after: [{ notify: 'the fridges are fine' }] });
    await hub.ask('board', 'ranking', 'setup', { stores: shops.map((s) => `guests-${s}`), how: 'last', gap: 5 * M, to: '#screen' });
    hub.setupDone();
    let mid, late;
    await day(hub, M, async (t, now) => {
      const all = shops.flatMap((s) => [1, 2].map((f) => [`fridge${s}${f}`, { points: [[now, 'temp', s === 2 && f === 1 && t >= 15 * H && t < 15 * H + 30 * M ? 12 : wave(now, 4, 1)]] }]));
      if (t % (5 * M) === 0) for (const s of shops) all.push([`counter${s}`, { points: [[now, 'guests', t < 10 * H ? 0 : Math.floor((t - 10 * H) / 600) * ((s * 3) % 7 + 1)]] }]);
      await hub.sayAll(all);
      if (t === 11 * H) { await hub.ask('device', 'screen4', 'unlink'); await hub.ask('group', 'g', 'desire', '#screen', { picture: 'summer' }); }
      if (t === 11 * H + M) { for (const s of [1, 2, 3]) await hub.say(`screen${s}`, { state: { picture: hub.screen(`screen${s}`).desired.picture } }); mid = await hub.ask('group', 'g', 'progress', '#screen'); }
      if (t === 12 * H) { const r = await hub.say('screen4', {}); await hub.say('screen4', { state: { picture: r.desired.picture } }); }
      if (t === 13 * H) { await hub.join('screen5', ['shop5', 'screen'], {}); late = (await hub.say('screen5', {})).desired.picture; await hub.say('screen5', { state: { picture: late } }); }
    }, 10 * H, 16 * H);
    hub.hours = 6; hub.day = { ...hub.sim.n };
    check('three of four at once; the one that was away is named', mid.of === 4 && mid.same === 3 && mid.not[0] === 'screen4', mid);
    check('a screen added later shows the same', late === 'summer', late);
    const end = await hub.ask('group', 'g', 'progress', '#screen');
    check('in the end all are the same', end.same === 5, end);
    check('told once of the warm fridge, and once that it is over', hub.sim.notes.length === 2, hub.notes());
    check('the ranking is on the screens, best first', hub.screen('screen5').show?.length === 5 && hub.screen('screen5').show[0][1] >= hub.screen('screen5').show[4][1], hub.screen('screen5').show);
  },

  // Thirty machines (or as many as asked), each telling its count every minute; a board shows the total at once.
  // Two and a half hours only, from 8:45: the rest of the day is the same again.
  async factory(hub, check, size) {
    const machines = Array.from({ length: size || 30 }, (_, i) => `m${i + 1}`);
    for (const m of machines) await hub.join(m, ['machine'], { silence: 300, routes: { made: `made-${m}` } });
    await hub.join('board', [], {}); await hub.say('board', {});
    await hub.ask('board', 'total', 'setup', { stores: machines.map((m) => `made-${m}`), how: 'last', total: true, gap: 5, to: 'board' });
    await hub.ask('rule', 'stop', 'setup', { when: { devices: '#machine', on: 'silent,back' }, then: [{ notify: 'a machine stopped talking' }], after: [{ notify: 'all are talking' }] });
    hub.setupDone();
    let shown;
    await day(hub, M, async (t, now) => {
      await hub.sayAll(machines.map((m, i) => [m, { points: [[now, 'made', Math.floor(t / 60) * (1 + (i % 3))]] }]).filter(([m]) => m !== 'm7' || t < 10 * H || t >= 11 * H));
      if (t === 9 * H + M) shown = hub.screen('board').show[0][1];
    }, 8.75 * H, 11.25 * H);
    const want = machines.reduce((a, _, i) => a + (9 * 60) * (1 + (i % 3)), 0);
    check('the board shows the total within the minute', shown === want, [shown, want]);
    check('told of the machine that stopped, and that it is back', hub.sim.notes.length === 2, hub.notes());
    // Looking back: a month of one line an hour for every machine side by side.
    hub.hours = 2.5;
    hub.day = { ...hub.sim.n };
    const before = { ...hub.sim.n };
    await Promise.all(machines.map((m) => hub.ask('store', `made-${m}`, 'summary', 0, 1e9)));
    hub.look = { calls: hub.sim.n.calls - before.calls, read: hub.sim.n.read - before.read };
  },
};
