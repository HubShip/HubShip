// A Workflow is settings, not code: a Trigger ("when"), a list of Steps, and Steps for when it is over ("after").
// The same settings can be made on the screen, written by hand or by an AI, taken out and handed to someone.
import { toOk } from './said.js';
import { WAYS } from './signed.js';
import { NAME } from './values.js';
import { calcWrong } from './sum.js';

/** The whole of it, for people who read this and for an AI that writes one (agent.js). */
export const FORMAT = `when   what lasts (it starts once, and is over once)
         { "of": T, "point": "temp", "above": 32 (or "below"), "back": 1, "for": "15m", "calm": "5m" }
              a value beyond its line. Each Dataset that these devices fill is judged by itself ("in": one Dataset)
         { "of": T, "point": "rain", "over": "1h", "how": "sum", "above": 20 }
              the same, of what a span of time holds: its "mean" (if nothing is said), its "sum", its "rise" (the last
              less the first: a meter, a fall is below 0), its "spread" (the highest less the lowest: a value that
              does not move). "over": a minute to a day, or "today" (since midnight by the clock of this Namespace)
         { "of": T, "state": "window", "is": "open" (or "not", "above", "below"), "for": "10m", "calm": … }
         { "of": T, "silent": true }                          a device stopped talking; over when it is back
       what happens
         { "of": T, "event": "press" }                        a device said so
         { "every": "1h" }   { "at": "07:30", "days": ["mon", …] }     a Schedule, by the clock of this Namespace
         { "at": "09:00", "dates": [1, 15, "last"] }          a trial: on these days of the month ("last": its last day)
         { "at": "sunset", "before": "30m" }     also "sunrise", and "after"; where this Namespace says it lies
         { "hand": true }                                     a person starts it; what is given with it is its data
         { "hook": true, "take": {"who": "sender.login"}, "signed": { "secret": "NAME", "header": "X-Hub-Signature-256", "prefix": "sha256=", "as": "hex" } }
              something outside said so. "take": which parts of it are kept, and under which name. "signed": only if
              the header holds the HMAC-SHA256 of the body, made with this Secret; or, for those that sign the time
              with it, { "secret": "NAME", "by": "stripe" | "slack" | "standard" } (see signed.js)
         a phone: { "hook": "automation" | "owntracks", "place": "home", "event": "arrived" }
steps  { "notify":  { "text": "…", "to": ["owner", "p…"] } }      "to" (a trial): only to the phones of these people
              "later": "07:00" (a trial): it is in the list at once, but goes to the phones then, with the others
              that wait for that time, as one notice
       { "desired": { "to": T, "set": {"fan": "on"}, "keep": true } }        "keep": leave the exceptions
       { "command": { "to": T, "name": "open", "args": {…}, "ttl": 60 } }
       { "wait":    { "limit": "10m", "until": {as "when": State, silent, event}, "onEvent": "stop", "onLimit": "continue" } }
       { "check":   { "of": one device, "state": "window", "is": "open" } }    also { of, "online": true },
                    { "of" | "in", "point": "temp", "above": 30 }, { "between": ["22:00", "06:00"] },
                    { "data": "long", "is": true }: what started it carried this (an Event's data, a hook's, a hand's)
       { "branch":  { "if": {…as check…}, "then": [steps], "else": [steps] } }
       { "read":    { "of" | "in", "point": "rain", "over": "1d", "how": "sum", "as": "rain" } }
              what a span of time holds (as in "when"; up to 7 days) is put with the answers: {{answer.rain}} in a
              text or in the body of a call, { "check": { "answer": "rain", "above": 10 } }
              a trial: "how" may also be "last" (the newest value), "min", "max"
       { "ask":     { "text": "Turn the heating on?", "limit": "30m", "as": "heat", "needs": 1, "to": [people] } }
              a trial: people are told, and the Workflow waits for an answer (POST flows/<id>/answer). Then the
              answer is with the others: true ("needs" people said yes), false (one said no), null (the limit passed);
              { "check": { "answer": "heat", "is": true } }. Only people answer: no program's key does
       { "calc":    { "as": "left", "is": "200 - answer.made" } }
              a trial: a number from other numbers, put with the answers. + - * / ( ), numbers, data.KEY, answer.KEY,
              and min max abs round sqrt exp ln pow. A part that is missing, or a division by zero: nothing (null);
              or(answer.total, 0): the first of them that is there (a sum that goes on from day to day begins at 0)
       { "keep":    { "as": one device or {"name": "data.dev"}, "values": {"level": "data.level"}, "state": {"battery": "answer.batt"} } }
              what came from outside (the Trigger's data, a call's answer) is kept as what that device said
       { "call":    { "url": "https://…", "method": "POST", "headers": {…}, "body": {…}, "keep": {"ok": "result.ok"} } }
              {{secret.NAME}} may be in it. "keep": which parts of the answer are kept, and under which name; so the
              judging can be left to another program: { "check": { "answer": "ok", "is": true } }
T      "all" | ["tag", "tag"] (has them all) | "d…" (one device) | "this" (in Steps: the device that started it)
A text may hold {{value}}, {{device}}, {{dataset}}, {{state.KEY}}, {{data.KEY}}, {{answer.KEY}},
{{name}} and {{time}}.`;

export const WORD = /^[a-z][a-z0-9_.-]{0,39}$/;
export const KEY = /^[\w.-]{1,40}$/, SET = /^s[\w-]{11}$/;
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/, WEEK = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const UNIT = { s: 1, m: 60, h: 3600, d: 86400 }, WEEKLONG = 7 * 86400;
export const SUN = ['sunrise', 'sunset'], HOWS = ['mean', 'sum', 'rise', 'spread'], READS = ['last', 'min', 'max']; // READS (a trial): only for a Step that reads
export const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const scalar = (v) => ['string', 'number', 'boolean'].includes(typeof v);
export function seconds(text) { const m = /^(\d{1,5})([smhd])$/.exec(text ?? ''); return m ? Number(m[1]) * UNIT[m[2]] : null; }
export const kindOf = (step) => Object.keys(step)[0];

// A position is a path into the settings: ['steps', 3] is the fourth Step, ['steps', 4, 'then', 0] the first inside a
// branch. It is also the Step's name in the trace, the same every time the Workflow runs.
export const nameOf = (pos, step) => `${pos.map((p) => (typeof p === 'number' ? p + 1 : p)).join('.')} ${kindOf(step)}`;
function listAt(flow, pos) { let list = flow[pos[0]]; for (let i = 1; i + 2 < pos.length; i += 2) list = list[pos[i]].branch[pos[i + 1]]; return list; }
export const stepAt = (flow, pos) => listAt(flow, pos)[pos.at(-1)];
export function next(flow, pos) {
  const p = [...pos];
  for (;;) {
    p[p.length - 1]++;
    if (p.at(-1) < listAt(flow, p).length) return p;
    if (p.length === 2) return null;
    p.splice(-2); // the end of a branch: back to the branch, then past it
  }
}

const TESTS = ['is', 'not', 'above', 'below'];
/** Exactly one test, with a plain value; a number for above and below. */
function testOk(c, only = TESTS) { const t = TESTS.filter((k) => c[k] !== undefined); return t.length === 1 && only.includes(t[0]) && (['above', 'below'].includes(t[0]) ? Number.isFinite(c[t[0]]) : scalar(c[t[0]])); }
export function compare(c, v) {
  if (c.is !== undefined) return v === c.is;
  if (c.not !== undefined) return v !== undefined && v !== c.not;
  return typeof v === 'number' && (c.above !== undefined ? v > c.above : v < c.below);
}
const lasts = (w) => ['for', 'calm'].every((k) => w[k] === undefined || (seconds(w[k]) !== null && seconds(w[k]) <= WEEKLONG));
const ofOk = (to, self) => toOk(to) || (self && to === 'this');
const whichSet = (w, self) => (w.in !== undefined ? SET.test(w.in) && w.of === undefined : ofOk(w.of, self));
/** Something about devices: State, silent, back, an event. For a Trigger (self: false) and for a wait's "until". */
function aboutDevices(w, what, self) {
  if (!ofOk(w.of, self)) return `${what}: which devices ("of")`;
  if (w.state !== undefined) return KEY.test(w.state) && testOk(w) ? null : `${what}: which part of the State, and exactly one of is, not, above, below`;
  if (w.silent !== undefined) return typeof w.silent === 'boolean' ? null : `${what}: silent is true or false`;
  return WORD.test(w.event ?? '') ? null : `${what}: what happens`;
}
const takeOk = (t) => t === undefined || (plain(t) && Object.keys(t).length <= 10 && Object.entries(t).every(([k, path]) => KEY.test(k) && typeof path === 'string' && /^[\w-]{1,40}(\.[\w-]{1,40}){0,5}$/.test(path)));
const signedOk = (s) => (s === undefined || (plain(s) && /^[\w-]{1,40}$/.test(s.secret ?? '') && (s.by !== undefined ? WAYS.includes(s.by) && Object.keys(s).length === 2 : /^[A-Za-z0-9-]{1,60}$/.test(s.header ?? '') && (s.prefix === undefined || (typeof s.prefix === 'string' && s.prefix.length <= 20)) && [undefined, 'hex', 'base64'].includes(s.as))) ? null : `when: signed needs a Secret, and a header (as is hex or base64) or by: ${WAYS.join(', ')}`);
function whenOk(w) {
  if (!plain(w)) return 'when: what starts it';
  const unknown = odd(w, WHEN_PARTS, 'when'); if (unknown) return unknown;
  if (w.person !== undefined && (w.person !== true || w.event === undefined || w.hook !== undefined)) return 'when: person is true, and only with the event of a device'; // a trial: somebody pressed it, so what a person set a moment ago does not hold it back
  if (w.hook !== undefined) {
    if (w.hook === true) return w.place !== undefined || w.event !== undefined ? 'when: only a phone names a place' : takeOk(w.take) ? signedOk(w.signed) : 'when: take names up to 10 parts, like {"who": "sender.login"}';
    return w.take === undefined && w.signed === undefined && ['automation', 'owntracks'].includes(w.hook) && (w.place === undefined || /^[\p{L}\p{N} _.-]{1,40}$/u.test(w.place)) && [undefined, 'arrived', 'left'].includes(w.event) ? null : 'when: hook is true, "automation" or "owntracks", with a place, and arrived or left';
  }
  if (w.hand !== undefined) return w.hand === true ? null : 'when: hand is true';
  if (w.every !== undefined) return seconds(w.every) >= 60 ? null : 'when: every is a minute or more';
  if (SUN.includes(w.at)) return [w.before, w.after].every((x) => x === undefined || (seconds(x) !== null && seconds(x) <= 6 * 3600)) && (w.before === undefined || w.after === undefined) && (w.days === undefined || (Array.isArray(w.days) && w.days.length > 0 && w.days.every((d) => WEEK.includes(d)))) ? null : 'when: sunrise or sunset, "before" or "after" up to 6h, days are like "mon"';
  if (w.dates !== undefined) return CLOCK.test(w.at) && w.days === undefined && Array.isArray(w.dates) && w.dates.length > 0 && w.dates.length <= 31 && w.dates.every((d) => d === 'last' || (Number.isInteger(d) && d >= 1 && d <= 31)) ? null : 'when: dates are days of the month, 1 to 31 or "last", with at (HH:MM) and without days';
  if (w.at !== undefined) return CLOCK.test(w.at) && (w.days === undefined || (Array.isArray(w.days) && w.days.length > 0 && w.days.every((d) => WEEK.includes(d)))) ? null : 'when: at is HH:MM, days are like "mon"';
  if (!lasts(w)) return 'when: for and calm are like "10m", up to 7 days';
  if (w.point !== undefined && (w.over !== undefined || w.how !== undefined) && !((w.over === 'today' || (seconds(w.over) >= 60 && seconds(w.over) <= 86400)) && (w.how === undefined || HOWS.includes(w.how)))) return 'when: over is a minute to a day, or "today"; how is mean, sum, rise or spread';
  if (w.point !== undefined) return NAME.test(w.point) && whichSet(w) && testOk(w, ['above', 'below']) && (w.back === undefined || w.back >= 0) ? null : 'when: whose values ("of" or "in"), which one, and above or below';
  if (w.silent !== undefined && w.silent !== true) return 'when: silent is true';
  return aboutDevices(w, 'when', false);
}
function conditionOk(c, what) {
  if (!plain(c)) return `${what}: a condition`;
  if (c.data !== undefined) return KEY.test(c.data) && testOk(c) ? null : `${what}: which part of what started it, and exactly one of is, not, above, below`;
  if (c.answer !== undefined) return KEY.test(c.answer) && testOk(c) ? null : `${what}: which part of the answer, and exactly one of is, not, above, below`;
  if (c.between !== undefined) return Array.isArray(c.between) && c.between.length === 2 && c.between.every((x) => CLOCK.test(x)) ? null : `${what}: between is two times of day`;
  if (c.point !== undefined) return NAME.test(c.point) && whichSet(c, true) && testOk(c, ['above', 'below']) ? null : `${what}: whose value, and above or below`;
  if (!(c.of === 'this' || /^d[\w-]{11}$/.test(c.of ?? ''))) return `${what}: which one device ("of")`;
  if (c.online !== undefined) return typeof c.online === 'boolean' ? null : `${what}: online is true or false`;
  return KEY.test(c.state ?? '') && testOk(c) ? null : `${what}: which part of the State, and exactly one of is, not, above, below`;
}
// A part whose name is not known would be kept and never do anything; so it is said when it is written.
const WHEN_PARTS = ['of', 'in', 'point', 'above', 'below', 'back', 'for', 'calm', 'over', 'how', 'state', 'is', 'not', 'silent', 'event', 'every', 'at', 'days', 'dates', 'before', 'after', 'hand', 'hook', 'take', 'signed', 'place', 'person'];
const IF_PARTS = ['of', 'in', 'point', 'state', 'online', 'between', 'data', 'answer', 'is', 'not', 'above', 'below', 'silent', 'event'];
const STEP_PARTS = { notify: ['text', 'to', 'later'], desired: ['to', 'set', 'keep'], command: ['to', 'name', 'args', 'ttl'], wait: ['limit', 'until', 'onEvent', 'onLimit'], check: IF_PARTS, branch: ['if', 'then', 'else'], read: ['of', 'in', 'point', 'over', 'how', 'as'], keep: ['as', 'values', 'state'], calc: ['as', 'is'], ask: ['text', 'limit', 'as', 'needs', 'to'], call: ['url', 'method', 'headers', 'body', 'keep'] };
const odd = (o, known, where) => { const k = plain(o) ? Object.keys(o).find((x) => !known.includes(x)) : undefined; return k === undefined ? null : `${where}: no such part: ${String(k).slice(0, 40)}`; };
const peopleOk = (to) => to === undefined || (Array.isArray(to) && to.length >= 1 && to.length <= 10 && to.every((x) => x === 'owner' || (typeof x === 'string' && /^p[\w-]{1,40}$/.test(x))));
function stepsOk(steps, depth, count) {
  if (!Array.isArray(steps)) return 'steps is a list';
  if (depth > 3) return 'branches are nested too deep';
  for (const step of steps) {
    if (!plain(step) || Object.keys(step).length !== 1) return 'a Step has exactly one part';
    if (++count.n > 30) return 'too many Steps';
    const kind = kindOf(step), s = step[kind];
    if (!plain(s)) return `${kind}: needs settings`;
    let bad = STEP_PARTS[kind] ? odd(s, STEP_PARTS[kind], kind) ?? (kind === 'wait' ? odd(s.until, IF_PARTS, 'wait: until') : kind === 'branch' ? odd(s.if, IF_PARTS, 'branch: if') : null) : null;
    if (bad) return bad;
    if (kind === 'wait') {
      const limit = seconds(s.limit);
      if (!limit || limit > WEEKLONG) bad = 'wait: needs a limit, up to 7 days';
      else if (s.until !== undefined) bad = plain(s.until) ? aboutDevices(s.until, 'wait', true) : 'wait: until what';
      if (!bad && [s.onEvent, s.onLimit].some((x) => ![undefined, 'stop', 'continue'].includes(x))) bad = 'wait: onEvent and onLimit are stop or continue';
    } else if (kind === 'check') bad = conditionOk(s, 'check');
    else if (kind === 'branch') bad = conditionOk(s.if, 'branch') ?? stepsOk(s.then ?? [], depth + 1, count) ?? stepsOk(s.else ?? [], depth + 1, count);
    else if (kind === 'command') bad = ofOk(s.to, true) ? commandOk(s) : 'command: to whom';
    else if (kind === 'desired') bad = ofOk(s.to, true) ? setOk(s.set) : 'desired: to whom';
    else if (kind === 'notify') {
      if (typeof s.text !== 'string' || !s.text.trim() || s.text.length > 300) bad = 'notify: a short text';
      else if (s.later !== undefined && !CLOCK.test(s.later)) bad = 'notify: later is a time of day, like "07:00"';
      else if (!peopleOk(s.to)) bad = 'notify: to is a list of people (their ids, or "owner"), up to 10';
    }
    else if (kind === 'call') bad = callOk(s);
    else if (kind === 'ask') bad = typeof s.text === 'string' && s.text.trim() && s.text.length <= 300 && seconds(s.limit) >= 60 && seconds(s.limit) <= WEEKLONG && KEY.test(s.as ?? '') && (s.needs === undefined || (Number.isInteger(s.needs) && s.needs >= 1 && s.needs <= 5)) && peopleOk(s.to) ? null : 'ask: a short text, a limit (a minute to 7 days), as what, and how many have to say yes ("needs": 1 to 5)';
    else if (kind === 'keep') bad = keepOk(s);
    else if (kind === 'calc') { const wrong = KEY.test(s.as ?? '') ? calcWrong(s.is) : 'as what'; bad = wrong && `calc: ${wrong}`; }
    else if (kind === 'read') bad = NAME.test(s.point ?? '') && whichSet(s, true) && (s.over === 'today' || (seconds(s.over) >= 60 && seconds(s.over) <= WEEKLONG)) && (s.how === undefined || HOWS.includes(s.how) || READS.includes(s.how)) && KEY.test(s.as ?? '') ? null : 'read: whose value ("of" or "in"), which one, over how long (up to 7 days), how (mean, sum, rise, spread, last, min, max), and as what';
    else bad = `no such part: ${kind}`;
    if (bad) return bad;
  }
  return null;
}
/** keep: what came from outside becomes what a device said. "as": that device (its id, or { "name": "data.dev" }: the
 *  one so named). "values" and "state": a name, and where it is found: "data.level", "answer.temp". */
function keepOk(s) {
  const from = (m, name) => m === undefined || (plain(m) && Object.keys(m).length >= 1 && Object.keys(m).length <= 16 && Object.entries(m).every(([k, path]) => name.test(k) && typeof path === 'string' && /^(data|answer)\.[\w.-]{1,40}$/.test(path)));
  if (!(typeof s.as === 'string' ? /^d[\w-]{1,40}$/.test(s.as) : plain(s.as) && typeof s.as.name === 'string' && /^(data|answer)\.[\w.-]{1,40}$/.test(s.as.name))) return 'keep: as which device (its id, or {"name": "data.…"})';
  if (!from(s.values, NAME) || !from(s.state, KEY) || (s.values === undefined && s.state === undefined)) return 'keep: values or state, each a name and where it is found, like {"level": "data.level"}';
  return null;
}
export function commandOk(s) { const ttl = s.ttl ?? 60; return WORD.test(s.name ?? '') && Number.isInteger(ttl) && ttl >= 1 && ttl <= WEEKLONG && JSON.stringify(s.args ?? null).length <= 2000 ? null : 'command: a name, small arguments, and an end'; }
export function setOk(set) { return plain(set) && Object.keys(set).length > 0 && Object.keys(set).length <= 20 && Object.keys(set).every((k) => KEY.test(k)) && JSON.stringify(set).length <= 2000 && (set.every === undefined || set.every === null || (Number.isInteger(set.every) && set.every >= 1 && set.every <= 86400)) ? null : 'desired: what to set, and small (every: seconds, from 1 to a day)'; }
function callOk(s) {
  let url = null; try { url = new URL(s.url); } catch { /* not an address */ }
  const headers = s.headers ?? {};
  if (!url || !['https:', 'http:'].includes(url.protocol) || url.username || url.password) return 'call: an https address';
  if (!['GET', 'POST', 'PUT', 'DELETE', 'PATCH'].includes(s.method ?? 'POST')) return 'call: which method';
  if (!plain(headers) || Object.keys(headers).length > 10 || Object.entries(headers).some(([k, v]) => !/^[A-Za-z0-9-]{1,40}$/.test(k) || typeof v !== 'string' || v.length > 500 || /[\r\n]/.test(v))) return 'call: headers are a few short texts';
  if (!takeOk(s.keep)) return 'call: keep names up to 10 parts, like {"ok": "result.ok"}';
  return JSON.stringify(s.body ?? null).length > 4000 ? 'call: the body is too large' : null;
}
/** null if the settings are a Workflow, else what is wrong. */
export function wrongWith(flow) {
  if (!plain(flow)) return 'not a Workflow';
  if (typeof flow.name !== 'string' || !flow.name.trim() || flow.name.length > 60) return 'a Workflow needs a name';
  // A part with a name that is not known would be kept and never do anything: said now, when it is written (seen with "otherwise" for "after").
  const odd = Object.keys(flow).find((k) => !['name', 'when', 'steps', 'after'].includes(k)); if (odd !== undefined) return `no such part: ${String(odd).slice(0, 40)} (a Workflow has name, when, steps and after)`;
  const count = { n: 0 }, bad = whenOk(flow.when) ?? stepsOk(flow.steps, 0, count) ?? (flow.after === undefined ? null : stepsOk(flow.after, 0, count));
  return bad ?? (flow.after && !isLasting(flow.when) ? 'after: only for what lasts (a value, a State, a silence)' : null);
}
export const isLasting = (w) => w.point !== undefined || w.state !== undefined || w.silent !== undefined;
/** The Steps, also those inside branches. */
export function* stepsOf(flow) { const walk = function* (l) { for (const s of l) { yield s; if (s.branch) { yield* walk(s.branch.then ?? []); yield* walk(s.branch.else ?? []); } } }; yield* walk(flow.steps); yield* walk(flow.after ?? []); }
/** The single devices and Datasets a Workflow names. Each must be here with it. */
export function namesIn(flow) {
  const l = [flow.when.of, flow.when.in];
  for (const s of stepsOf(flow)) { const x = s[kindOf(s)]; l.push(x.to, x.of, x.in, x.until?.of, x.if?.of, x.if?.in); }
  return [...new Set(l.filter((x) => typeof x === 'string' && x !== 'all' && x !== 'this'))];
}
/** The hosts a Workflow calls, and the Secrets it uses. */
export function reachesOut(flow) {
  const hosts = new Set(), secrets = new Set(flow.when.signed ? [flow.when.signed.secret] : []);
  for (const { call } of stepsOf(flow)) if (call) { hosts.add(new URL(call.url).host); for (const m of JSON.stringify(call).matchAll(/\{\{\s*secret\.([\w-]{1,40})\s*\}\}/g)) secrets.add(m[1]); }
  return { hosts: [...hosts], secrets: [...secrets] };
}

// ---- the clock on the wall ----
const forms = new Map();
/** Seconds between the clock of a zone ("Asia/Tokyo") and UTC, at a time. Summer time is in it. */
function shift(zone, t) {
  if (!forms.has(zone)) forms.set(zone, new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }));
  const p = Object.fromEntries(forms.get(zone).formatToParts(t * 1000).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) / 1000 - Math.floor(t);
}
export function zoneOk(zone) { try { shift(zone, 0); return typeof zone === 'string' && zone.length < 60; } catch { return false; } }
export const clock = (zone, t) => new Date((t + shift(zone, t)) * 1000).toISOString().slice(11, 16);
export function inClock([from, to], zone, t) { const c = clock(zone, t); return from <= to ? c >= from && c < to : c >= from || c < to; } // a span may cross midnight
/** Where midnight was, by the clock of a zone. */
export function dayStart(zone, t) { const s = shift(zone, t); return Math.floor((t + s) / 86400) * 86400 - s; }
/** When the sun comes up and goes down at a spot ([north, east], in degrees), on day n counted from noon of 1 January
 *  2000: { rise, set } in seconds, good to a minute or two; null where it does neither that day (near the poles).
 *  The sums are those of the "sunrise equation". */
export function sun(n, [lat, lon]) {
  const R = Math.PI / 180, sin = (x) => Math.sin(x * R), cos = (x) => Math.cos(x * R);
  const j = n - lon / 360, M = (357.5291 + 0.98560028 * j) % 360, C = 1.9148 * sin(M) + 0.02 * sin(2 * M) + 0.0003 * sin(3 * M);
  const L = (M + C + 180 + 102.9372) % 360, noon = 2451545 + j + 0.0053 * sin(M) - 0.0069 * sin(2 * L), tilt = Math.asin(sin(L) * sin(23.4397)) / R;
  const c = (sin(-0.833) - sin(lat) * sin(tilt)) / (cos(lat) * cos(tilt));
  if (Math.abs(c) > 1) return null;
  const half = Math.acos(c) / R / 360, unix = (day) => Math.round((day - 2440587.5) * 86400);
  return { rise: unix(noon - half), set: unix(noon + half) };
}
export const spotOk = (w) => Array.isArray(w) && w.length === 2 && w.every((x) => Number.isFinite(x)) && Math.abs(w[0]) <= 90 && Math.abs(w[1]) <= 180;
/** When a Schedule comes round next. where: the spot of the Namespace, for the sun; without it the sun never comes. */
export function nextTime(when, zone, now, where = null) {
  if (when.every !== undefined) { const s = seconds(when.every); return (Math.floor(now / s) + 1) * s; }
  if (SUN.includes(when.at)) {
    if (!where) return null;
    const by = (seconds(when.after) ?? 0) - (seconds(when.before) ?? 0), n0 = Math.round(now / 86400 + 2440587.5 - 2451545) - 2;
    for (let n = n0; n < n0 + 400; n++) {
      const s = sun(n, where), t = s && (when.at === 'sunrise' ? s.rise : s.set) + by;
      if (t && t > now && (!when.days || when.days.includes(WEEK[(Math.floor((t + shift(zone, t)) / 86400) + 4) % 7]))) return t;
    }
    return null;
  }
  const [h, m] = when.at.split(':').map(Number), today = Math.floor((now + shift(zone, now)) / 86400);
  const dated = (day) => { const d = new Date(day * 86400_000), n = d.getUTCDate(); return when.dates.includes(n) || (when.dates.includes('last') && new Date((day + 1) * 86400_000).getUTCDate() === 1); };
  for (let day = today; day < today + (when.dates ? 100 : 9); day++) { // a 31st may be two months away
    if (when.dates && !dated(day)) continue;
    if (when.days && !when.days.includes(WEEK[(day + 4) % 7])) continue;
    const wall = day * 86400 + h * 3600 + m * 60, t = wall - shift(zone, wall - shift(zone, wall));
    if (t > now) return t;
  }
}

/** What started a run is kept with it, but not more than this. Of more, the short parts stay, in their order. */
export function brief(data, most = 1000) {
  if (data === null || data === undefined || JSON.stringify(data).length <= most) return data ?? null;
  const out = {};
  if (plain(data)) for (const [k, v] of Object.entries(data)) if (scalar(v) && JSON.stringify(v).length <= 200 && JSON.stringify({ ...out, [k]: v }).length <= most) out[k] = v;
  return out;
}
/** The parts of what came from outside that the Workflow asked for (take, keep): { who: 'sender.login' }. */
export const taken = (body, take) => Object.fromEntries(Object.entries(take).map(([k, path]) => [k, path.split('.').reduce((o, p) => (o !== null && typeof o === 'object' && Object.hasOwn(o, p) ? o[p] : undefined), body)]).filter(([, v]) => scalar(v)).map(([k, v]) => [k, typeof v === 'string' ? v.slice(0, 200) : v]));
/** Puts what the Trigger carried into a text. What is not there becomes "?": a text never fails. */
export function fill(text, about) {
  return text.replace(/\{\{\s*([a-z]+)(?:\.([\w.-]{1,40}))?\s*\}\}/g, (_, what, key) => {
    const v = ['state', 'data'].includes(what) ? (key ? about.data?.[key] : undefined) : what === 'answer' ? (key ? about.answer?.[key] : undefined) : what === 'value' ? about.data?.value : ['name', 'device', 'dataset', 'time'].includes(what) ? about[what] : undefined;
    return v === undefined || v === null || typeof v === 'object' ? '?' : String(v).slice(0, 60);
  });
}
/** The same for the body of a call. {{secret.NAME}} is left as it is: only Home can put a Secret in. What an Event
 *  carried must not be able to ask for one, so "{{" in it is broken up. */
export function fillBody(body, about) {
  if (typeof body === 'string') return body.split(/(\{\{\s*secret\.[\w-]{1,40}\s*\}\})/).map((part, i) => (i % 2 ? part : fill(part, about).replaceAll('{{', '{ {'))).join('');
  if (Array.isArray(body)) return body.map((v) => fillBody(v, about));
  return plain(body) ? Object.fromEntries(Object.entries(body).map(([k, v]) => [k, fillBody(v, about)])) : body;
}
