// When Cloudflare's share of the day is used up. What was used is not counted here: only Cloudflare knows all of it.
/** Cloudflare refuses with a message like this. */
export const isQuota = (e) => /Exceeded allowed .* (free tier|Free plan)|daily (request )?limit/i.test(String(e?.message ?? e));
/** Seconds until it is likely back: midnight universal time, and a little more (it has come back late). */
export const untilReset = (now = Date.now()) => Math.ceil(((Math.floor(now / 86_400_000) + 1) * 86_400_000 + 30 * 60_000 - now) / 1000);
