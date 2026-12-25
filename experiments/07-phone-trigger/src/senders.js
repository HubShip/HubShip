// Turns what a phone sends into events of one shape, whatever app sent it.
// An event says what happened, where (a place the owner named, never coordinates) and when (the phone's time).

const PLACE = /^[\p{L}\p{N} _.-]{1,40}$/u;

/** OwnTracks, HTTP mode: https://owntracks.org/booklet/tech/json/ . One request carries one message. */
export function fromOwnTracks(message) {
  if (message === null) return { events: [], note: 'empty' }; // the app sends empty bodies now and then
  if (message._type === 'transition') {
    if (!['enter', 'leave'].includes(message.event) || !Number.isFinite(message.tst)) return { events: [], note: 'a transition this check cannot read' };
    const place = PLACE.test(message.desc ?? '') ? message.desc : 'somewhere';
    return {
      events: [{
        // The same message sent twice (the app sends again when it got no answer) gives the same id.
        id: `owntracks:${message.tid ?? ''}:${message.rid ?? place}:${message.event}:${message.tst}`,
        type: message.event === 'enter' ? 'arrived' : 'left',
        place,
        at: message.tst * 1000,
        source: 'owntracks',
      }],
    };
  }
  // A position: where the phone is. This check keeps none of it; only that the phone was heard from.
  if (message._type === 'location') return { events: [], note: 'position', heard: true };
  // Encrypted with a secret set in the app: unreadable here.
  if (message._type === 'encrypted') return { events: [], note: 'encrypted' };
  return { events: [], note: `ignored: ${String(message._type).slice(0, 20)}` };
}

/** An automation on the phone (iPhone Shortcuts, or anything that can POST JSON): { "event": "arrived", "place": "home" }. */
export function fromAutomation(body, now) {
  if (!['arrived', 'left'].includes(body?.event) || !PLACE.test(body?.place ?? '')) return { events: [], note: 'refused' };
  // The phone sends no time and no id. The minute stands in for both, so a double tap is one event.
  const minute = Math.floor(now / 60_000);
  return { events: [{ id: `automation:${body.place}:${body.event}:${minute}`, type: body.event, place: body.place, at: now, source: 'automation' }] };
}
