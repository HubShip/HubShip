// A trial: an installation that was deployed straight from a repository (a fork, connected to Workers Builds). Nobody
// ran an installer there, so nobody put the five Secrets in. With SELF_MADE=1 in its settings and none of the five
// set, the product makes them itself at its first request and keeps them in Home. With any of the five set, or
// without SELF_MADE, nothing here applies.
//
// How people get in there (Home does it; this file is what the entrance and the places need of it):
//   - The screen lives at one random address, /<door>/. "/" leads there until the screen has been opened once;
//     after that "/" is not there. The door can be made anew from the screen.
//   - As long as no manager has a passkey, whoever has the address is the owner: no signing in.
//   - Once a manager has made a passkey, everyone signs in. Only then can people be added: a manager, or a viewer,
//     each through a link that works once.
//   - When nobody gets in any more, whoever can set Secrets on the Cloudflare account sets one named RESET (any value):
//     the door is made anew, every passkey and account is forgotten, and "/" leads to the door once more. The
//     devices, the values and the settings stay. The same value does this once; another value does it again.
//
// What this gives up, next to an install with Secrets:
//   - the keys lie in the same store as what they protect (reading the store gives both);
//   - the first request of every fresh isolate wakes Home once, whatever its path; so does "/" until the screen has
//     been opened, and a wrong door at most once in ten seconds.
import { random } from './bytes.js';

export const selfMade = (env) => env.SELF_MADE === '1' && !env.DOOR_HASH && !env.UPDATER_HASH && !env.SETUP_HASH && !env.MINT_KEY && !env.SEAL_KEY;

/** For Home: what it keeps. Made in one go, with nothing awaited, so two first requests get the same. */
export const newlyMade = () => ({ door: random(), updater: random(), mint: random(), seal: random(), shown: false });

// What Home made, kept while this isolate lives. The keys never change; the door does, when someone makes it anew.
let known = null, asked = 0, opened = false;
const ask = async (env) => { asked = Date.now(); return (known = await env.HOME.getByName('home').made()); };
/** The settings with what was made added: for the entrance, and for a place that makes a key. */
export async function whole(env) {
  if (!selfMade(env)) return env;
  return { ...env, ...(known ?? await ask(env)) };
}
/** A door this isolate does not know: it may have been made anew through another one. Asks again, but not at every wrong path. */
export async function again(env) {
  if (!selfMade(env) || Date.now() - asked < 10_000) return null;
  return { ...env, ...(await ask(env)) };
}
/** The door was made anew through this isolate: what it knew is old. */
export const forget = () => { known = null; };
/** "/": the door, until the screen has been opened once; after that, null. */
export async function frontDoor(env) {
  if (!selfMade(env) || opened) return null;
  const door = await env.HOME.getByName('home').front();
  if (!door) opened = true;
  return door;
}
