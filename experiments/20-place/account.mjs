// Puts the hub on the account under a random name (kept in .check/, never in git), and takes it away again.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), wrangler = join(here, '..', 'node_modules', '.bin', 'wrangler');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function put(label) {
  const dir = join(here, '.check', label), file = join(dir, 'state.json');
  if (!existsSync(file)) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const s = { name: `check-${randomBytes(6).toString('hex')}`, OWNER: randomBytes(24).toString('hex'), SECRET: randomBytes(24).toString('hex') };
    writeFileSync(file, JSON.stringify(s), { mode: 0o600 });
    writeFileSync(join(dir, 'secrets.json'), JSON.stringify({ OWNER: s.OWNER, SECRET: s.SECRET }), { mode: 0o600 });
  }
  const s = JSON.parse(readFileSync(file, 'utf8')), env = { ...process.env, CI: '1' };
  const hide = (t) => String(t).replaceAll(s.name, '<name>').replaceAll(s.OWNER, '<key>').replaceAll(s.SECRET, '<key>').replace(/[a-z0-9-]+\.workers\.dev/g, '<address>').replace(/\b[0-9a-f]{32}\b/g, '<id>');
  const stop = () => {
    const d = spawnSync(wrangler, ['delete', '--name', s.name, '--force'], { cwd: here, encoding: 'utf8', env });
    if (d.status === 0) rmSync(dir, { recursive: true, force: true });
    console.log(d.status === 0 ? 'deleted from the account' : `NOT deleted: ${hide(d.stdout + d.stderr)}`);
  };
  const args = (round) => ['deploy', '--name', s.name, '--secrets-file', join(dir, 'secrets.json'), '--var', `ROUND:${round}`];
  const r = spawnSync(wrangler, args(0), { cwd: here, encoding: 'utf8', env });
  let round = 0;
  /** An update: the same code again, as a new version. The devices go on meanwhile, so it must not block. */
  const again = () => new Promise((ok) => { const c = spawn(wrangler, [...args(++round), ...(process.env.NIGHT_HOW ?? '').split(' ').filter(Boolean)], { cwd: here, stdio: 'ignore', env }); c.on('close', (code) => ok(code === 0)); });
  const base = /https:\/\/[^\s]+\.workers\.dev/.exec(r.stdout)?.[0];
  if (r.status !== 0 || !base) { stop(); throw new Error(hide(r.stdout + r.stderr)); }
  for (let good = 0, i = 0; good < 8; i++) { // just after a deployment some requests still miss
    if (i > 240) { stop(); throw new Error('it did not come up'); }
    try { good = (await fetch(`${base}/p/ready/o/${s.OWNER}/do`, { method: 'POST', body: '{"call":"woke"}' })).ok ? good + 1 : 0; } catch { good = 0; }
    await sleep(500);
  }
  console.log('on the account');
  return { base, OWNER: s.OWNER, hide, stop, again };
}
