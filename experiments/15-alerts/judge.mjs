// One judge for one alert. Pure: it is told the time, and answers with what to say. The same code could run in an
// Object, with the alarm set to due().
//   line     { above | below }       the line
//   back     how far a value must come back over the line before it counts as over (0: the line itself)
//            late: use it only once someone was told, for deciding that it is over. While waiting, the line itself counts.
//   hold     seconds it must last before anyone is told
//   calm     seconds it must be fine again before that is told
//   again    seconds after which an alert that goes on is told once more (0: never)
//   quiet    after this many alerts in an hour, the rest of the hour is told as one ("it keeps going on and off")
export function judge({ above, below, back = 0, late = false, hold = 0, calm = 0, again = 0, quiet = 0 }) {
  let over = false, state = 'fine', since = 0, told = 0, starts = [];
  const beyond = (v) => { const b = over && !(late && state === 'waiting') ? back : 0; return above !== undefined ? v > above - b : v < below + b; };
  const step = (now) => {
    const out = [];
    if (state === 'waiting' && over && now - since >= hold) {
      state = 'on'; told = now;
      starts = starts.filter((t) => now - t < 3600);
      if (!quiet || starts.length < quiet) out.push('alert'); else if (starts.length === quiet) out.push('on and off');
      starts.push(now);
    }
    if (state === 'ending' && !over && now - since >= calm) { state = 'fine'; if (!quiet || starts.length <= quiet) out.push('fine again'); }
    if (state === 'on' && again && now - told >= again) { told = now; out.push('still'); }
    return out;
  };
  return {
    value(now, v) {
      const before = step(now), was = over;
      over = beyond(v);
      if (over && !was) { if (state === 'fine') { state = 'waiting'; since = now; } else if (state === 'ending') state = 'on'; }
      if (!over && was) { if (state === 'waiting') state = 'fine'; else if (state === 'on') { state = 'ending'; since = now; } }
      return [...before, ...step(now)];
    },
    step,
    /** When it has to be asked again even if no value comes. */
    due: () => (state === 'waiting' ? since + hold : state === 'ending' ? since + calm : state === 'on' && again ? told + again : null),
  };
}

/** Silence: nothing heard for `after` seconds. */
export function silence({ after }) {
  let last = null, gone = false;
  return {
    heard(now) { last = now; if (gone) { gone = false; return ['back']; } return []; },
    step(now) { if (last !== null && !gone && now - last >= after) { gone = true; return ['silent']; } return []; },
  };
}
