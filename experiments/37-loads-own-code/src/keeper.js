// Check 37, third part: the "keeper", a second Worker on the owner's account that would hold the key and bring in updates.
// It runs the owner's updater (owner/update.mjs) as it is; only "deploy", "healthy" and "rollBack" are written here,
// as calls to Cloudflare's API. In the check, the API and the release host are stand-ins on this machine.
import { update } from '../../../owner/update.mjs';

const once = async (env) => {
  const scripts = `${env.API}/accounts/${env.ACCOUNT}/workers/scripts/${env.TARGET}`, auth = { Authorization: `Bearer ${env.TOKEN}` };
  const asked = await (await fetch(`${scripts}/deployments`, { headers: auth })).json();
  const current = asked.result.deployments[0]?.annotations?.['workers/tag'] ?? null;
  let files = [];
  try {
    return await update({
      trusted: { releases: env.RELEASES, keys: JSON.parse(env.KEYS) }, current,
      write: async (checked) => { files = checked; },
      deploy: async (version) => {
        const form = new FormData();
        form.set('metadata', new Blob([JSON.stringify({ main_module: 'worker.mjs', compatibility_date: '2026-12-01', annotations: { 'workers/tag': version } })], { type: 'application/json' }));
        for (const f of files) form.set(f.path, new Blob([f.bytes], { type: 'application/javascript+module' }), f.path);
        const answer = await fetch(scripts, { method: 'PUT', headers: auth, body: form });
        if (!answer.ok) throw new Error(`the deploy was refused: ${answer.status}`);
      },
      healthy: async (version) => { try { return (await (await fetch(env.HEALTH)).json()).version === version; } catch { return false; } },
      rollBack: async (version) => { await fetch(`${scripts}/deployments`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ back_to: version }) }); },
    });
  } catch (e) { return { installed: null, stopped: String(e.message).slice(0, 200) }; }
};

export default {
  // No way in from outside on a real account: only the timer. In the check, /run stands in for the timer.
  async fetch(request, env) { return env.LOCAL_CHECK === 'yes' && new URL(request.url).pathname === '/run' ? Response.json(await once(env)) : new Response('not found', { status: 404 }); },
  async scheduled(event, env, ctx) { ctx.waitUntil(once(env)); },
};
