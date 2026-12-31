// The entrance. Everything from outside arrives here, and almost all of it gets the same answer: nothing here.
//
// There are two doors, each a long random first part of the path, made at install. The product keeps only
// their hashes, so reading its settings does not give a door away.
//   /<door>/...     the owner's screen. Getting in still needs a passkey.
//   /<updater key>  for the owner's updater: which version answers, and what the owner allowed. Read only.
// And one address for each device, each Workflow that listens to the outside, and each program of the owner's own:
// /<key> (place/road.js). A key carries a mark that only this installation can make, so a made-up one is turned away
// here, before any Object is woken for it.
// A wrong path, a path without a door, and plain HTTP all look the same from outside, and none of them
// reaches an Object.
import { placeOf, readKey } from './place/keys.js';
import { isQuota, untilReset } from './budget.js';
import { same, sha256hex } from './bytes.js';
import { Home } from './home.js';
import { again, forget, frontDoor, whole } from './made.js';
import { LARGEST } from './place/files.js';
import { Place } from './place/place.js';
import { program, road } from './place/road.js';
import { APP_CSS, APP_JS, BOARD_JS, BOARD_PAGE, MARKS, PAGE, SW_JS, VIEW_JS, VIEW_PAGE } from './screen.js';

export { Home, Place };

const nothing = () => new Response('not found\n', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });

// The page may load only its own two files and talk only to its own address. The door is part of the address,
// so no address is ever passed on to another site.
const GUARD = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'no-store',
};
// keep: asked for by a name that carries a mark of what is in it. The browser of the one who asked may keep it; nothing between may.
const file = (body, type, keep = false) => new Response(body, { headers: { 'Content-Type': type, ...GUARD, ...(keep ? { 'Cache-Control': 'private, max-age=31536000, immutable' } : {}) } });

const isHash = (v) => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);

export default {
  // A trial (check 31): HEAD. With it, every path of the product begins with the same word, /<HEAD>/…, and the Worker
  // is deployed with a few still files and told to run only for paths under that word (run_worker_first), while a path
  // with no file is answered by the still "not found" page (not_found_handling). A request to a made-up path then
  // never starts the Worker, which matters on a paid plan, where every start is paid for, refused or not. Under the
  // word, what is refused gets that same still page, so that the two "not found" look alike.
  async fetch(request, env) {
    if (!env.HEAD) return answer(request, env, new URL(request.url).pathname, '');
    const url = new URL(request.url), head = `/${env.HEAD}`;
    const r = url.pathname.startsWith(`${head}/`) ? await answer(request, env, url.pathname.slice(head.length), head) : nothing();
    return r.status === 404 && env.ASSETS && r.headers.get('Content-Type')?.startsWith('text/plain') ? env.ASSETS.fetch(new Request(new URL('/not-here', url))) : r;
  },
};

/** pathname: the path without the head; head: what stands before it ('' when there is none). */
async function answer(request, env, pathname, head) {
  {
    try {
      const url = new URL(request.url);
      // Plain HTTP reaches a Worker as it is; whatever was in it has already crossed the network in the clear.
      // LOCAL is for working on the product on one's own machine, and is never set by an install.
      if (url.protocol !== 'https:' && env.LOCAL !== '1') return nothing();
      // A trial (made.js): deployed straight from a repository, it makes its doors and keys itself, and "/" leads to its door until the screen has been opened.
      const given = env;
      env = await whole(given);
      // Installed without doors of its own: closed to everyone.
      if (!isHash(env.DOOR_HASH) || !isHash(env.UPDATER_HASH)) return nothing();
      if (env.made && pathname === '/' && request.method === 'GET') { const door = await frontDoor(given); return door ? new Response(null, { status: 302, headers: { Location: `${head}/${door}/`, ...GUARD } }) : nothing(); }

      const [, first, ...rest] = pathname.split('/');
      // A trial: a device that is a page of a browser (screen/board.js). Only the mark in the key is looked at here, and nothing is woken; the line it then opens is checked like any other.
      if (request.method === 'GET' && rest.length === 1 && ['screen', 'screen.js', 'screen.css'].includes(rest[0])) return (await readKey(env, first))?.id[0] !== 'd' ? nothing() : rest[0] === 'screen' ? file(BOARD_PAGE, 'text/html; charset=utf-8') : rest[0] === 'screen.js' ? file(BOARD_JS, 'text/javascript; charset=utf-8') : file(APP_CSS, 'text/css; charset=utf-8');
      // An app's key with nothing after it means the place itself, like the same with a slash after it.
      if (first?.includes('.')) return rest.length || /^[^.]+\.a/.test(first) ? await program(request, env, first, rest.join('/'), Object.fromEntries(url.searchParams), nothing) : await road(request, env, first, nothing);
      if (!/^[A-Za-z0-9_-]{32,128}$/.test(first ?? '')) return nothing();
      const hash = await sha256hex(first);
      const home = () => env.HOME.getByName('home');

      if (same(hash, env.UPDATER_HASH)) {
        if (request.method !== 'GET' || rest.length) return nothing();
        return Response.json(await home().status(), { headers: { 'Cache-Control': 'no-store' } });
      }
      if (!same(hash, env.DOOR_HASH)) { const now = await again(given); if (!now || !same(hash, now.DOOR_HASH)) return nothing(); env = now; }
      const door = env.made ? first : undefined; // Home looks at it once more: it knows the door of this moment

      const path = rest.join('/');
      if (request.method === 'GET') {
        if (!rest.length) return new Response(null, { status: 302, headers: { Location: `${head}/${first}/`, ...GUARD } }); // the page finds its files next to it
        if (path === '') return file(PAGE, 'text/html; charset=utf-8');
        if (path === 'app.js') return file(APP_JS, 'text/javascript; charset=utf-8');
        if (path === 'app.css') return file(APP_CSS, 'text/css; charset=utf-8', url.searchParams.get('v') === MARKS.css);
        // The page for looking at values: a page of its own, behind the same door and the same passkey.
        if (path === 'view') return new Response(null, { status: 302, headers: { Location: `${head}/${first}/view/`, ...GUARD } });
        if (path === 'view/') return file(VIEW_PAGE, 'text/html; charset=utf-8');
        if (path === 'view/view.js') return file(VIEW_JS, 'text/javascript; charset=utf-8', url.searchParams.get('v') === MARKS.view);
        if (path === 'sw.js') return file(SW_JS, 'text/javascript; charset=utf-8');
      }
      if (!path.startsWith('api/') || !['GET', 'POST'].includes(request.method)) return nothing();

      // A page that stays open hears at once what happens in a place.
      const live = /^api\/namespaces\/([\w-]+)\/live$/.exec(path);
      if (live) {
        const who = request.headers.get('Upgrade') === 'websocket' && await home().live({ cookie: request.headers.get('Cookie'), origin: url.origin, requestOrigin: request.headers.get('Origin'), ns: live[1], door });
        return who ? placeOf(env, live[1]).fetch(new Request('https://place/', { headers: { Upgrade: 'websocket', 'X-Screen': who } })) : nothing();
      }

      let body = null;
      if (request.method === 'POST' && path === 'api/import') body = request.body; // it may be large: it flows through
      else if (request.method === 'POST' && /^api\/namespaces\/[\w-]+\/files$/.test(path)) { // a file as it is
        if (!(Number(request.headers.get('Content-Length') ?? NaN) <= LARGEST)) return Response.json({ error: 'too large' }, { status: 413, headers: GUARD });
        body = await request.arrayBuffer();
      }
      else if (request.method === 'POST') {
        const text = await request.text();
        if (text.length > 100_000) return Response.json({ error: 'too large' }, { status: 413, headers: GUARD });
        try { body = text ? JSON.parse(text) : {}; } catch { return Response.json({ error: 'not JSON' }, { status: 400, headers: GUARD }); }
      }
      const out = await home().screen({
        method: request.method,
        path: path.slice(4),
        body,
        query: Object.fromEntries(url.searchParams),
        cookie: request.headers.get('Cookie'),
        origin: url.origin,
        host: url.hostname,
        requestOrigin: request.headers.get('Origin'),
        door,
      });
      if (out.anew) forget();
      const headers = new Headers(GUARD);
      if (out.cookie) headers.set('Set-Cookie', out.cookie);
      if (out.download !== undefined) {
        headers.set('Content-Type', out.type ?? 'application/x-ndjson; charset=utf-8');
        headers.set('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(out.file ?? `export-${new Date().toISOString().slice(0, 10)}.ndjson`)}`);
        return new Response(out.download, { status: out.status, headers });
      }
      return Response.json(out.body, { status: out.status, headers });
    } catch (e) {
      console.error('entrance', e.message);
      // Past a door, with the day's free allowance used up: say so, and when to come back, so that devices
      // wait instead of knocking. (A path without a door never gets this far: it has its answer already.)
      if (isQuota(e)) {
        const retry = untilReset();
        return Response.json({ error: 'quota', retry }, { status: 503, headers: { 'Retry-After': String(retry), 'Cache-Control': 'no-store' } });
      }
      return nothing();
    }
  }
}
