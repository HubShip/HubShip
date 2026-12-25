// How a service proves that it was the one who sent something: it knows a Secret, and puts a mark made with it (an
// HMAC-SHA256) into a header. Most sign what they send, and no more: "signed" then names the header (see flowdef.js).
// Some sign the time with it, each in its own way. Those are here by name: { "signed": { "secret": "NAME", "by": "stripe" } }.
// The time has to be close to now, so that something overheard is worth nothing a little later.
// This only finds out what was signed and what the mark is. Home, which can open the Secret, compares (Home.signed).
const LATE = 300; // seconds, before or after: what these services tell their users to allow

const BY = {
  // Stripe-Signature: t=1700000000,v1=<hex>,v1=<hex, while the Secret is being changed>,v0=…
  stripe(head, text) {
    const parts = head('Stripe-Signature').split(',').map((p) => p.trim().split('=')), at = parts.find(([k]) => k === 't')?.[1];
    return { at, text: `${at}.${text}`, said: parts.filter(([k]) => k === 'v1').map(([, v]) => v ?? '') };
  },
  // X-Slack-Request-Timestamp: 1700000000, X-Slack-Signature: v0=<hex>
  slack(head, text) {
    const at = head('X-Slack-Request-Timestamp');
    return { at, text: `v0:${at}:${text}`, said: [head('X-Slack-Signature')], prefix: 'v0=', id: (body) => body?.event_id };
  },
  // The way several services share (standardwebhooks.com): webhook-id, webhook-timestamp, webhook-signature: v1,<base64> v1,<base64>
  standard(head, text) {
    const id = head('webhook-id'), at = head('webhook-timestamp');
    return { at, text: `${id}.${at}.${text}`, said: head('webhook-signature').split(' ').filter((s) => s.startsWith('v1,')).map((s) => s.slice(3)), as: 'base64', whsec: true, id: () => id };
  },
};
export const WAYS = Object.keys(BY);

/** What Home is to compare, or null if there is nothing to compare or it is too old. id: which part names this one. */
export function marks(signed, headers, text, now) {
  const head = (name) => headers[name.toLowerCase()] ?? '', way = BY[signed.by]?.(head, text);
  if (!way) return head(signed.header) ? { text, said: [head(signed.header)], prefix: signed.prefix, as: signed.as } : null;
  const said = way.said.filter(Boolean).slice(0, 5);
  return /^\d{1,12}$/.test(way.at ?? '') && Math.abs(now - Number(way.at)) <= LATE && said.length ? { ...way, said } : null;
}
