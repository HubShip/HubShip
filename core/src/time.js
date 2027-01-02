// Time. Kept as milliseconds of universal time; read and shown in the one time zone of this HubShip.
const DAY = 86_400_000, formats = new Map();
function parts(ms, zone) {
  let f = formats.get(zone);
  if (!f) formats.set(zone, f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }));
  return Object.fromEntries(f.formatToParts(ms).map((p) => [p.type, Number(p.value)]));
}
export function zoneOk(zone) { try { new Intl.DateTimeFormat('en-US', { timeZone: zone }); return typeof zone === 'string' && zone !== ''; } catch { return false; } }

// How far the zone is ahead of universal time at this moment. It only ever changes on a quarter of an hour.
const offsets = new Map();
export function offset(ms, zone) {
  const key = `${Math.floor(ms / 900_000)} ${zone}`; let at = offsets.get(key);
  if (at === undefined) {
    if (offsets.size > 5000) offsets.clear();
    const p = parts(ms, zone), whole = Math.floor(ms / 1000) * 1000;
    offsets.set(key, at = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - whole);
  }
  return at;
}
/** A moment written as the clock on the wall of this zone says it → milliseconds. local: as if it were universal time. */
export function fromLocal(local, zone) {
  const first = local - offset(local, zone);
  return local - offset(first, zone);
}
/** What the clock on the wall says, as if it were universal time. */
export const toLocal = (ms, zone) => ms + offset(ms, zone);
export const dayStart = (ms, zone) => fromLocal(Math.floor(toLocal(ms, zone) / DAY) * DAY, zone);
export const weekday = (ms, zone) => new Date(toLocal(ms, zone)).getUTCDay(); // 0: Sunday
export const minuteOfDay = (ms, zone) => Math.floor((((toLocal(ms, zone) % DAY) + DAY) % DAY) / 60_000);

/** 2027-01-01T09:00:00.000+09:00 */
export function show(ms, zone) {
  const o = offset(ms, zone), m = Math.abs(Math.round(o / 60_000));
  return new Date(ms + o).toISOString().slice(0, -1) + (o < 0 ? '-' : '+') + String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}

const FORM = /^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d)(?::(\d\d)(?:[.,](\d{1,9}))?)?)?\s*(Z|[+-]\d\d(?::?\d\d)?)?$/i;
/** Reads a time: { ms, guessed } (guessed: it had no offset and was read in the zone), or null. Seconds since 1970 are fine too. */
export function read(text, zone) {
  if (typeof text === 'number') { const ms = Math.round(text < 1e11 ? text * 1000 : text); return Number.isFinite(ms) && ms > 0 && ms < 8.64e15 ? { ms, guessed: false } : null; }
  const m = FORM.exec(typeof text === 'string' ? text.trim() : '');
  if (!m) return null;
  const [, y, mo, d, h = 0, mi = 0, s = 0, f = '', o] = m;
  const local = Date.UTC(y, mo - 1, d, h, mi, s, Number(f.padEnd(3, '0').slice(0, 3)));
  const back = new Date(local);
  if (back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== Number(d) || h > 23 || mi > 59 || s > 60) return null; // the 31st of February
  if (!o) return { ms: fromLocal(local, zone), guessed: true };
  if (/z/i.test(o)) return { ms: local, guessed: false };
  const n = o.replace(':', ''), minutes = Number(n.slice(1, 3)) * 60 + Number(n.slice(3) || 0);
  return { ms: local - (n[0] === '-' ? -1 : 1) * minutes * 60_000, guessed: false };
}

/** The next moment after "after" that fits { every: 'day' | 'hour' | 'month', at: 'HH:MM' (for an hour only the minute counts), days: [0…6], date: 1…31 (for a month) }. */
export function next({ every = 'day', at = '00:00', days, date = 1 }, after, zone) {
  const [h, m] = at.split(':').map(Number);
  if (every === 'month') { // on the 31st: on the last day of a shorter month
    const l = new Date(toLocal(after, zone)), y = l.getUTCFullYear(), mo = l.getUTCMonth();
    for (let i = 0; i < 3; i++) { const ms = fromLocal(Date.UTC(y, mo + i, Math.min(date, new Date(Date.UTC(y, mo + i + 1, 0)).getUTCDate()), h, m), zone); if (ms > after) return ms; }
  }
  if (every === 'hour') {
    let t = Math.floor(toLocal(after, zone) / 3_600_000) * 3_600_000 + m * 60_000;
    for (;; t += 3_600_000) { const ms = fromLocal(t, zone); if (ms > after) return ms; }
  }
  for (let day = Math.floor(toLocal(after, zone) / DAY), i = 0; i < 9; i++, day++) {
    const ms = fromLocal(day * DAY + (h * 60 + m) * 60_000, zone);
    if (ms > after && (!days?.length || days.includes(weekday(ms, zone)))) return ms;
  }
  return after + DAY;
}
/** The whole hour or day before this moment: [from, to). */
export function before(every, ms, zone) {
  const step = every === 'hour' ? 3_600_000 : DAY, to = Math.floor(toLocal(ms, zone) / step) * step;
  return [fromLocal(to - step, zone), fromLocal(to, zone)];
}
/** The periods of a table, by their names: whole days, but for what is still to come. lastWeek: the seven days before today. */
export const PERIODS = ['today', 'yesterday', 'week', 'lastWeek', 'month', 'thisMonth', 'lastMonth', 'year'];
export function period(name, now, zone) {
  const today = dayStart(now, zone), back = (n) => dayStart(today - n * DAY + DAY / 4, zone), l = new Date(toLocal(now, zone)), first = (n) => fromLocal(Date.UTC(l.getUTCFullYear(), l.getUTCMonth() + n, 1), zone), to = back(-1);
  return { today: { from: today, to }, yesterday: { from: back(1), to: today }, week: { from: back(6), to }, lastWeek: { from: back(7), to: today }, month: { from: back(29), to }, thisMonth: { from: first(0), to }, lastMonth: { from: first(-1), to: first(0) }, year: { from: first(-11), to } }[name];
}
/** A period by its name: { from, to }. */
export function span(name, now, zone) {
  const today = dayStart(now, zone);
  return name === 'yesterday' ? { from: dayStart(today - 1, zone), to: today } : { from: name === 'hour' ? now - 3_600_000 : today, to: now + 60_000 };
}
/** null when this moment is within the hours and on the days; else what does not fit. { between: ['21:00', '07:00'], days: [0…6] } */
export function within({ days, between }, now, zone) {
  if (days?.length && !days.includes(weekday(now, zone))) return { day: weekday(now, zone) };
  if (between) { const m = minuteOfDay(now, zone), [f, t] = between.map((x) => { const [h, mi] = x.split(':').map(Number); return h * 60 + mi; }); if (!(f <= t ? m >= f && m < t : m >= f || m < t)) return { time: show(now, zone).slice(11, 16) }; }
  return null;
}
