// Shows what the deployed worker has kept. The key is read from .check/, so it never appears in a command line.
//   npm run events:07 -- https://<name>.<subdomain>.workers.dev
import { load } from './setup.mjs';

const target = process.argv.slice(2).find((a) => /^https?:\/\//.test(a));
if (!target) {
  console.error('Give the address the deploy printed:  npm run events:07 -- https://<name>.<subdomain>.workers.dev');
  process.exit(2);
}
const answer = await fetch(`${target.replace(/\/+$/, '')}/events`, { headers: { Authorization: `Bearer ${load().key}` } });
const kept = answer.ok ? await answer.json() : { status: answer.status };
if (kept.events) kept.events = kept.events.map((e) => ({ ...e, at: new Date(e.at).toISOString(), got: new Date(e.got).toISOString(), late: Boolean(e.late) }));
console.log(JSON.stringify(kept, null, 2));
