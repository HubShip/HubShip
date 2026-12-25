// What needs no server: the shape of a Workflow, the clock on the wall, texts, judging, phones, and the day's estimate.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { budget, isQuota, untilReset } from '../core/src/budget.js';
import { readPhone } from '../core/src/phone.js';
import { clock, compare, fill, fillBody, inClock, namesIn, nextTime, reachesOut, wrongWith, zoneOk } from '../core/src/place/flowdef.js';
import { beyond, due, fine, see, tick } from '../core/src/place/judge.js';

const D = 'd' + 'A'.repeat(11), S = 's' + 'A'.repeat(11), at = (iso) => Date.parse(iso) / 1000;

test('a Workflow that makes sense, in every form it can take', () => {
  const steps = [{ notify: { text: 'x' } }];
  for (const when of [
    { of: ['house 1'], point: 'temp', above: 32, back: 1, for: '15m', calm: '5m' }, { in: S, point: 'temp', below: 3 }, { of: D, state: 'window', is: 'open', for: '10m' }, { of: 'all', silent: true },
    { of: D, event: 'press' }, { every: '1h' }, { at: '07:00', days: ['mon'] }, { hook: true }, { hook: 'owntracks', place: '家', event: 'arrived' },
  ]) assert.equal(wrongWith({ name: 'x', when, steps }), null, JSON.stringify(when));
  const all = { name: 'x', when: { of: D, state: 'a', is: 1 }, after: steps, steps: [
    { desired: { to: ['a', 'b'], set: { fan: 'on' }, keep: true } }, { command: { to: 'this', name: 'open', args: { sec: 2 }, ttl: 60 } }, { wait: { limit: '10m', until: { of: 'this', silent: false }, onEvent: 'stop' } },
    { check: { between: ['22:00', '06:00'] } }, { branch: { if: { of: 'this', online: true }, then: [{ branch: { if: { in: S, point: 't', above: 1 }, then: steps } }], else: steps } }, { call: { url: 'https://api.example.com/x', headers: { A: '{{secret.T}}' }, body: { v: '{{value}}' } } }] };
  assert.equal(wrongWith(all), null);
  assert.deepEqual(namesIn(all).sort(), [D, S]); assert.deepEqual(reachesOut(all), { hosts: ['api.example.com'], secrets: ['T'] });
});
test('settings that are not a Workflow are refused, with the reason', () => {
  const ok = { name: 'x', when: { of: D, event: 'press' }, steps: [] };
  for (const [bad, why] of [
    [{ ...ok, name: '' }, /name/], [{ ...ok, when: {} }, /which devices/], [{ ...ok, when: { of: D, point: 'temp' } }, /above or below/], [{ ...ok, when: { of: D, point: 'temp', above: 1, below: 0 } }, /above or below/],
    [{ ...ok, when: { of: D, state: 'a', is: 1, above: 2 } }, /exactly one/], [{ ...ok, when: { of: 'this', event: 'x' } }, /which devices/], [{ ...ok, when: { of: D, state: 'a', is: 1, for: 'long' } }, /10m/],
    [{ ...ok, when: { every: '5s' } }, /minute/], [{ ...ok, when: { at: '25:00' } }, /HH:MM/], [{ ...ok, when: { hook: true, place: '家' } }, /only a phone/], [{ ...ok, after: [] }, /after/],
    [{ ...ok, steps: [{ wait: {} }] }, /limit/], [{ ...ok, steps: [{ wait: { limit: '30d' } }] }, /limit/], [{ ...ok, steps: [{ run: { code: 'x' } }] }, /no such part/], [{ ...ok, steps: [{ notify: { text: 'a' }, wait: { limit: '1m' } }] }, /exactly one/],
    [{ ...ok, steps: [{ desired: { to: [], set: { a: 1 } } }] }, /to whom/], [{ ...ok, steps: [{ desired: { to: 'all', set: { every: 0 } } }] }, /every/], [{ ...ok, steps: [{ call: { url: 'https://user:pw@example.com/' } }] }, /https/], [{ ...ok, steps: [{ call: { url: 'https://e.example/', headers: { 'X-A': 'a\r\nX-B: b' } } }] }, /headers/],
    [{ ...ok, steps: Array.from({ length: 31 }, () => ({ notify: { text: 'a' } })) }, /too many/],
  ]) assert.match(wrongWith(bad) ?? 'fine', why, JSON.stringify(bad).slice(0, 120));
});
test('the clock is the one on the wall of the place, also when summer time begins and ends', () => {
  assert.ok(zoneOk('Asia/Tokyo')); assert.ok(!zoneOk('Mars/Base')); assert.equal(clock('Asia/Tokyo', at('2026-12-24T03:04:00Z')), '12:04');
  const noon = at('2026-12-24T12:00:00Z'); // 21:00 in Tokyo, a Thursday
  assert.equal(nextTime({ every: '1h' }, 'UTC', noon + 5), noon + 3600);
  assert.equal(nextTime({ at: '07:30' }, 'Asia/Tokyo', noon), at('2026-12-24T22:30:00Z')); assert.equal(nextTime({ at: '21:00' }, 'Asia/Tokyo', noon), noon + 86400, 'not the moment that is now');
  assert.equal(nextTime({ at: '07:00', days: ['mon'] }, 'Asia/Tokyo', noon), at('2026-12-27T22:00:00Z'));
  assert.equal(nextTime({ at: '07:00' }, 'Europe/Berlin', at('2027-03-27T12:00:00Z')), at('2027-03-28T05:00:00Z'), 'the clock went forward in the night'); assert.equal(nextTime({ at: '07:00' }, 'Europe/Berlin', at('2027-10-30T12:00:00Z')), at('2027-10-31T06:00:00Z'));
  assert.deepEqual(['12:59', '13:00', '20:59', '21:00'].map((t) => inClock(['22:00', '06:00'], 'Asia/Tokyo', at(`2026-12-24T${t}:00Z`))), [false, true, true, false]);
});
test('conditions compare what is there, and never guess', () => {
  assert.equal(compare({ above: 30 }, 31), true); assert.equal(compare({ above: 30 }, '31'), false, 'a text is not a number'); assert.equal(compare({ below: 5 }, undefined), false);
  assert.equal(compare({ not: 'open' }, undefined), false, 'not known is not "not open"'); assert.equal(compare({ not: 'open' }, 'closed'), true);
});
test('a text is filled from what the Trigger carried, and never fails; a call cannot be made to give a Secret', () => {
  const about = { name: '温度', device: 'a', data: { value: 31.5, window: 'open', nested: { a: 1 }, bad: '{{secret.T}}' }, time: '12:04' };
  assert.equal(fill('{{name}}: {{value}} 度、窓は {{state.window}}（{{time}}）', about), '温度: 31.5 度、窓は open（12:04）'); assert.equal(fill('{{state.missing}} {{state.nested}} {{unknown}} {{ value }}', about), '? ? ? 31.5'); assert.equal(fill('{{value}}', { data: null }), '?');
  assert.deepEqual(fillBody({ a: ['{{value}}', 3], b: 'x {{secret.T}} {{state.bad}}' }, about), { a: ['31.5', 3], b: 'x {{secret.T}} { {secret.T}}' });
});
test('what lasts: it starts once, after a while; a dip does not end it; over once', () => {
  const d = { above: 32, back: 1, for: 900, calm: 300 }, st = fine(), v = (t, x) => see(d, st, t, beyond(d, st, x));
  assert.deepEqual([v(0, 33), v(600, 31), v(700, 33), v(1500, 34)], [[], [], [], []]); assert.equal(due(d, st), 1600); assert.equal(tick(d, st, 1599), null); assert.equal(tick(d, st, 1600), 'start');
  assert.deepEqual([v(1700, 31.5), v(1800, 30), v(1900, 33), v(2000, 30)], [[], [], [], []]); assert.equal(due(d, st), 2300); assert.equal(tick(d, st, 2300), 'over'); assert.equal(due(d, st), null);
  const now = { above: 32 }, s2 = fine(); assert.deepEqual(see(now, s2, 5, true), ['start']); assert.deepEqual(see(now, s2, 6, true), []); assert.deepEqual(see(now, s2, 7, false), ['over']);
});
test('what a phone sends becomes "arrived" or "left" at a named place, and nothing else is kept', () => {
  const now = 1_798_000_000, enter = { _type: 'transition', event: 'enter', desc: 'home', tid: 'mt', tst: now - 5, lat: 35.6, lon: 139.7, acc: 12 };
  assert.deepEqual(readPhone('automation', { event: 'arrived', place: '家' }, now), [{ id: `automation:家:arrived:${Math.floor(now / 60)}`, type: 'arrived', place: '家', at: now }]);
  assert.deepEqual(readPhone('owntracks', enter, now), [{ id: `owntracks:mt:home:enter:${now - 5}`, type: 'arrived', place: 'home', at: now - 5 }], 'no coordinates');
  for (const [kind, body] of [['automation', { event: 'exploded', place: '家' }], ['automation', { event: 'arrived', place: '<script>' }], ['owntracks', { _type: 'location', lat: 35.6, lon: 139.7, tst: now }], ['owntracks', { _type: 'encrypted', data: 'xx' }], ['owntracks', null]]) assert.deepEqual(readPhone(kind, body, now), []);
});
test('the day is added up, and a used-up allowance is told apart', () => {
  const b = budget([{ id: 'main', objectRequests: 20_000, workerRequests: 5, rowsWritten: 30_000 }, { id: 'n', error: 'x' }]);
  assert.deepEqual([b.total.rowsWritten, b.percent.objectRequests, b.tightest], [30_000, 20, 'rowsWritten']);
  const u = { workerRequests: 1, objectRequests: 2, rowsWritten: 3 }, s = budget([{ id: 'a', used: { today: u, yesterday: null, most: [{ name: 'x', percent: 1 }] } }, { id: 'b', used: { today: u, yesterday: u, most: [{ name: 'y', percent: 9 }] } }, { id: 'c', error: 'x' }]).used;
  assert.deepEqual([s.today.rowsWritten, s.yesterday.rowsWritten, s.most.map((m) => m.ns + m.name)], [6, 3, ['by', 'ax']]);
  assert.ok(isQuota(new Error('Exceeded allowed rows written in Durable Objects free tier.'))); assert.ok(!isQuota(new Error('Network connection lost.')));
  assert.equal(untilReset(Date.UTC(2026, 11, 24, 23, 0, 0)), 5400); assert.equal(untilReset(Date.UTC(2026, 11, 24, 0, 10, 0)), 24 * 3600 + 20 * 60);
});
