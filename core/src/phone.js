// Turns what a phone sends into Events of one shape, whatever app sent it: what happened ("arrived", "left"),
// where (a place the owner named, never coordinates), and when (the phone's time).
const PLACE = /^[\p{L}\p{N} _.-]{1,40}$/u;

/** kind: "owntracks" (the OwnTracks app, HTTP mode) or "automation" (iPhone Shortcuts, or anything that can POST
 *  { "event": "arrived", "place": "home" }). Returns the Events; what cannot be read gives none. */
export function readPhone(kind, body, now) {
  if (body === null || typeof body !== 'object') return [];
  if (kind === 'owntracks') {
    // https://owntracks.org/booklet/tech/json/ . Positions ("location") are not kept: only that it came and went.
    if (body._type !== 'transition' || !['enter', 'leave'].includes(body.event) || !Number.isFinite(body.tst)) return [];
    const place = PLACE.test(body.desc ?? '') ? body.desc : 'somewhere';
    // The app sends again when it got no answer; the same message gives the same id.
    return [{ id: `owntracks:${String(body.tid ?? '').slice(0, 8)}:${place}:${body.event}:${body.tst}`, type: body.event === 'enter' ? 'arrived' : 'left', place, at: body.tst }];
  }
  if (kind === 'automation') {
    if (!['arrived', 'left'].includes(body.event) || !PLACE.test(body.place ?? '')) return [];
    // The phone sends no time and no id. The minute stands in for both, so that a double tap is one Event.
    return [{ id: `automation:${body.place}:${body.event}:${Math.floor(now / 60)}`, type: body.event, place: body.place, at: now }];
  }
  return [];
}
