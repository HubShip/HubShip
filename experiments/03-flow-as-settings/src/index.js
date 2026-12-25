// The entrance. It only passes requests to the thing's object, and only for those who carry the key.
// Without the key the answer is "not found" and nothing is touched.
import { FlowRunner, stepsOf } from './runner.js';
import { Thing, rowsOf } from './thing.js';

export { FlowRunner, Thing };

const digest = (text) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));

async function hasKey(request, env) {
  if (!env.CHECK_KEY) return false; // no key set: closed to everyone
  const given = /^Bearer (.+)$/.exec(request.headers.get('Authorization') ?? '')?.[1] ?? '';
  // Compared as digests of equal length, so the time taken says nothing about the key.
  return crypto.subtle.timingSafeEqual(await digest(given), await digest(env.CHECK_KEY));
}

export default {
  async fetch(request, env) {
    if (!(await hasKey(request, env))) return new Response('not found', { status: 404 });
    const url = new URL(request.url);
    const m = url.pathname.match(/^\/t\/([a-z0-9-]{1,40})\/(flow|state|fail|event|cancel|report)$/);
    if (!m) return new Response('not found', { status: 404 });
    const thing = env.THING.getByName(m[1]);
    const by = url.searchParams.get('by');
    const body = request.method === 'POST' ? await request.json() : null;
    if (m[2] === 'flow') await thing.setFlow(body);
    if (m[2] === 'state') await thing.setState(body);
    if (m[2] === 'fail') await thing.failNextSends(body.n);
    if (m[2] === 'event') return Response.json(await thing.event(by, body));
    if (m[2] === 'cancel') await thing.cancel(by, body.run);
    if (m[2] === 'report') {
      const report = await thing.report();
      for (const run of report.runs) if (run.by === 'workflows') run.steps = stepsOf(run.id);
      return Response.json({ ...report, rows: rowsOf(m[1]) });
    }
    return Response.json({ ok: true });
  },
};
