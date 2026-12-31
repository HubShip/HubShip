// A trial: an installation that was deployed straight from a repository (a fork, connected to Workers Builds). Nobody
// ran an installer there, so nobody put the five Secrets in. With SELF_MADE=1 in its settings and none of the five
// set, the product makes them itself at its first request and keeps them in Home, and whoever opens the address
// first makes the first passkey. With any of the five set, or without SELF_MADE, nothing here applies.
//
// What this gives up, next to an install with Secrets:
//   - the keys lie in the same store as what they protect (reading the store gives both);
//   - the door is no secret: "/" leads to it, so anyone who has the address sees the page that asks for a passkey;
//   - the first request of every fresh isolate wakes Home once, whatever its path.
import { random } from './bytes.js';

export const selfMade = (env) => env.SELF_MADE === '1' && !env.DOOR_HASH && !env.UPDATER_HASH && !env.SETUP_HASH && !env.MINT_KEY && !env.SEAL_KEY;

/** For Home: what it keeps. Made in one go, with nothing awaited, so two first requests get the same. */
export const newlyMade = () => ({ door: random(), updater: random(), setup: random(), mint: random(), seal: random() });

// What Home made, kept while this isolate lives. None of it changes, but for "setup", which ends with the first passkey.
let known = null;
/** The settings with what was made added: for the entrance, and for a place that makes a key. fresh: ask again whether the first passkey is still to be made. */
export async function whole(env, fresh = false) {
  if (!selfMade(env)) return env;
  if (!known || (fresh && known.setup)) known = await env.HOME.getByName('home').made();
  return { ...env, ...known };
}
