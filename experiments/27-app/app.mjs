// Check 27: what an app on the owner's computer would do after the first install: look, update, take back,
// make a new setup code, remove. Only Node's own modules and plain HTTP calls to Cloudflare: no wrangler, no npm.
// That is what lets it be packed, together with Node, into one file that a person starts (see check.mjs).
//   app <home folder> status
//   app <home folder> update <release folder> <version>
//   app <home folder> back
//   app <home folder> code
//   app <home folder> remove
// <home folder>/state.json holds { account, token, name, address, updater }. In a real app the token would come
// from the person's own login to Cloudflare; here it is given. Nothing secret is printed.
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const API = 'https://api.cloudflare.com/client/v4';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main([home, what, ...rest]) {
  const state = JSON.parse(readFileSync(join(home, 'state.json'), 'utf8'));
  const script = `/accounts/${state.account}/workers/scripts/${state.name}`;
  const call = async (path, init = {}) => {
    const r = await fetch(API + path, { ...init, headers: { Authorization: `Bearer ${state.token}`, ...(typeof init.body === 'string' ? { 'Content-Type': 'application/json' } : {}) } });
    let body = null; try { body = await r.json(); } catch { /* no JSON */ }
    return { status: r.status, ok: r.ok && body?.success !== false, result: body?.result, errors: (body?.errors ?? []).map((e) => `${e.code}: ${String(e.message).replace(/[0-9a-f]{32}/g, '<id>').slice(0, 140)}`) };
  };
  const answers = async () => { try { const r = await fetch(`${state.address}/${state.updater}`); return r.ok ? await r.json() : { status: r.status }; } catch { return null; } };
  // Which release runs, as Cloudflare tells it: the newest deployment, its version, and the tag put on that version.
  const running = async () => {
    const d = await call(`${script}/deployments`);
    const list = (d.result?.deployments ?? []).sort((a, b) => Date.parse(b.created_on) - Date.parse(a.created_on));
    const tags = [];
    for (const dep of list.slice(0, 5)) { const id = dep.versions?.[0]?.version_id; const v = await call(`${script}/versions/${id}`); tags.push({ id, tag: v.result?.annotations?.['workers/tag'] ?? v.result?.metadata?.annotations?.['workers/tag'] ?? null }); }
    return { status: d.status, errors: d.errors, deployments: list.length, tags };
  };
  const untilItSays = async (version, tries = 60) => { let asked = 0; for (; asked < tries; asked++) { const a = await answers(); if (a?.version === version && a.ok === true) return { well: true, asked: asked + 1 }; await sleep(1000); } return { well: false, asked }; };
  const t = Date.now(), done = (x) => ({ what, ms: Date.now() - t, ...x });

  if (what === 'status') {
    const r = await running(), a = await answers();
    return done({ ok: r.status === 200 && a?.ok === true, deployments: r.deployments, releaseAsCloudflareTellsIt: r.tags[0]?.tag ?? null, releaseAsTheHubTellsIt: a?.version ?? null, hubSaysItIsWell: a?.ok ?? null, errors: r.errors });
  }
  if (what === 'update') {
    const [folder, version] = rest;
    const worker = readFileSync(join(folder, version, 'worker.mjs')), settings = JSON.parse(readFileSync(join(folder, version, 'wrangler.json'), 'utf8'));
    const form = new FormData();
    // The secrets stay as they are (keep_bindings): the app does not have them, and does not need them.
    form.set('metadata', new Blob([JSON.stringify({ main_module: 'worker.mjs', compatibility_date: settings.compatibility_date,
      bindings: [...settings.durable_objects.bindings.map((b) => ({ type: 'durable_object_namespace', name: b.name, class_name: b.class_name })), { type: 'plain_text', name: 'RELEASES', text: 'http://127.0.0.1:8799' }, { type: 'plain_text', name: 'TRUSTED', text: '' }],
      keep_bindings: ['secret_text'], annotations: { 'workers/tag': version, 'workers/message': `release ${version}` } })], { type: 'application/json' }));
    form.set('worker.mjs', new File([worker], 'worker.mjs', { type: 'application/javascript+module' }));
    const put = await call(script, { method: 'PUT', body: form });
    if (!put.ok) return done({ ok: false, status: put.status, errors: put.errors });
    const well = await untilItSays(version);
    return done({ ok: well.well, status: put.status, askedUntilTheNewReleaseSaidItIsWell: well.asked });
  }
  if (what === 'back') {
    const r = await running(), before = r.tags.find((x) => x.tag && x.tag !== r.tags[0]?.tag);
    if (!before) return done({ ok: false, why: 'no release before this one', deployments: r.deployments, errors: r.errors });
    const post = await call(`${script}/deployments`, { method: 'POST', body: JSON.stringify({ strategy: 'percentage', versions: [{ version_id: before.id, percentage: 100 }], annotations: { 'workers/message': 'taken back' } }) });
    if (!post.ok) return done({ ok: false, status: post.status, errors: post.errors });
    const well = await untilItSays(before.tag);
    return done({ ok: well.well, status: post.status, from: r.tags[0]?.tag, to: before.tag, askedUntilTheOldReleaseAnswered: well.asked });
  }
  if (what === 'code') {
    // A new setup code: the way back in when every passkey is lost. Only its hash goes to Cloudflare.
    const code = randomBytes(32).toString('base64url'), before = await running();
    const put = await call(`${script}/secrets`, { method: 'PUT', body: JSON.stringify({ name: 'SETUP_HASH', text: createHash('sha256').update(code).digest('hex'), type: 'secret_text' }) });
    if (put.ok) writeFileSync(join(home, 'code.txt'), code + '\n', { mode: 0o600 });
    await sleep(3000);
    const after = await running(), a = await answers();
    return done({ ok: put.ok && a?.ok === true, status: put.status, errors: put.errors, deploymentsBefore: before.deployments, deploymentsAfter: after.deployments, releaseStillThere: after.tags[0]?.tag ?? null, hubSaysItIsWell: a?.ok ?? null });
  }
  if (what === 'remove') {
    const del = await call(`${script}?force=true`, { method: 'DELETE' });
    await sleep(3000);
    const a = await answers();
    return done({ ok: del.ok, status: del.status, errors: del.errors, hubStillAnswers: a?.ok === true });
  }
  return { ok: false, why: 'usage: app <home folder> status | update <release folder> <version> | back | code | remove' };
}

// Started by Node, the arguments come after the script's path. Packed into one file, Node puts the file's own path there.
main(process.argv.slice(2))
  .then((r) => { console.log(JSON.stringify(r)); process.exitCode = r.ok ? 0 : 1; }, (e) => { console.log(JSON.stringify({ ok: false, error: String(e.message).slice(0, 200) })); process.exitCode = 1; });
