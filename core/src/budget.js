// What this installation will use of the free allowance in a day. Each place works out its own part from its settings
// (place/place.js, day()); here it is added up. That is an estimate, and says so. Next to it stands what was
// really used, as far as the places could count it (place/usage.js).
//
// Cloudflare's free plan, per day and per account (reset at 00:00 UTC, in practice some minutes later):
export const FREE = { workerRequests: 100_000, objectRequests: 100_000, rowsWritten: 100_000 };

/** days: [{ id, name, devices, workerRequests, objectRequests, rowsWritten }] */
export function budget(days) {
  const total = Object.fromEntries(Object.keys(FREE).map((k) => [k, days.reduce((x, d) => x + (d[k] ?? 0), 0)]));
  const percent = Object.fromEntries(Object.keys(FREE).map((k) => [k, Math.round((total[k] / FREE[k]) * 1000) / 10]));
  const used = (when) => { const l = days.map((d) => d.used?.[when]).filter(Boolean); return l.length ? Object.fromEntries([...Object.keys(FREE), 'rowsRead'].map((k) => [k, l.reduce((x, u) => x + (u[k] ?? 0), 0)])) : null; }; // rowsRead: counted, not estimated (a trial)
  return { free: FREE, freeRead: 5_000_000, total, percent, used: { today: used('today'), yesterday: used('yesterday'), most: days.flatMap((d) => (d.used?.most ?? []).map((m) => ({ ...m, ns: d.id }))).sort((x, y) => y.percent - x.percent).slice(0, 5) }, tightest: Object.keys(percent).sort((x, y) => percent[y] - percent[x])[0], places: days };
}

/** When the allowance is used up, Cloudflare refuses with a message like this. */
export const isQuota = (e) => /Exceeded allowed .* (free tier|Free plan)|daily (request )?limit/i.test(String(e?.message ?? e));
/** Seconds until the allowance is likely back: 00:00 UTC, and half an hour more (it has come back late). */
export function untilReset(nowMs = Date.now()) {
  const next = (Math.floor(nowMs / 86_400_000) + 1) * 86_400_000 + 30 * 60_000;
  return Math.ceil((next - nowMs) / 1000);
}
