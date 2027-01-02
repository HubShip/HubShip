// The entrance. Only what comes to one of the four paths of this HubShip arrives here (keys.js); everything else is answered by
// Cloudflare with the files in core/still, and the Worker is not started. After the path comes a token that says what the URL is
// for. What was made up is refused here, without waking the Object that keeps everything (hubship.js).
import { DurableObject } from 'cloudflare:workers';
import { pathOf, readToken } from './keys.js';
import { HubShip } from './hubship.js';
import { APP_CSS, APP_JS, LOGO, MARK, PAGE, SW_JS } from './screen.js';
import FONT from './screen/font.bin';
import ICON from './screen/icon.bin';
import { isQuota, untilReset } from './quota.js';

export { HubShip };
// The form before this one kept its data under these names. Cloudflare deletes what a class kept when the class goes, so they stay, and do nothing.
export class Home extends DurableObject {}
export class Place extends DurableObject {}

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Max-Age': '86400' };
const nothing = () => Response.json({ error: 'not found' }, { status: 404, headers: { 'Cache-Control': 'no-store', ...CORS } });
// The page may load only its own files and talk only to its own address. The URL is what lets one in, so it is never passed on.
const GUARD = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; manifest-src 'self'; connect-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store',
};
const file = (body, type) => new Response(body, { headers: { 'Content-Type': `${type}; charset=utf-8`, ...GUARD } });
const kept = (body, type, seconds) => new Response(body, { headers: { 'Content-Type': type, ...GUARD, 'Cache-Control': `private, max-age=${seconds}` } });
const go = (to) => new Response(null, { status: 302, headers: { Location: to, ...GUARD } });

/** The Object starts again on its older data; only then can it be told that every browser has to begin anew. */
async function goneBack(env) {
  for (let i = 0; i < 5; i++) { await new Promise((r) => setTimeout(r, 1500)); try { await env.HUBSHIP.getByName('hubship').anew(); return; } catch (e) { console.error('after going back', e.message); } }
}

const MAIL = 1_500_000; // of a mail, so much is read: what it says has to fit into one record (Cloudflare: 2 MB)
let secret = null, opened = false; // kept while this isolate lives; the secret of the marks never changes

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url), [, use, first = '', ...rest] = url.pathname.split('/'), path = rest.join('/');
    // Plain HTTP has already crossed the network in the clear. LOCAL is for working on the product on one's own machine.
    if (url.protocol !== 'https:' && env.LOCAL !== '1') return nothing();
    const inside = env.HUBSHIP.getByName('hubship');
    let known = false;
    try {
      if (url.pathname === env.CONSOLE_PATH) { // until the console has been opened once, its path alone leads there
        if (request.method !== 'GET') return nothing();
        const door = opened && !env.RESET ? null : await inside.front();
        if (!door) { opened = true; return go('/?opened'); } // the page there says what to do
        return go(`${door}/`);
      }
      if (!/^[pcsdawf][\w-]{44}$/.test(first) || `/${use}/` !== pathOf(env, first[0])) return nothing(); // each kind under its own path only
      const token = await readToken(secret ??= await inside.mark(), first);
      if (!token) return nothing();
      known = true;
      if (token.kind === 'p') {
        if (request.method === 'GET') {
          if (!rest.length) return go(`${url.pathname}/`);
          if (path === '') return (await inside.isDoor(token.hash)) ? file(PAGE, 'text/html') : nothing();
          const part = { 'app.js': [APP_JS, 'text/javascript'], 'app.css': [APP_CSS, 'text/css'] }[path]; // the page names them by what is in them: the browser may keep them until that changes
          if (part) return url.searchParams.get('v') === MARK ? kept(part[0], part[1] + '; charset=utf-8', 365 * 86400) : file(...part);
          if (path === 'sw.js') return file(SW_JS, 'text/javascript');
          if (path === 'font') return kept(FONT, 'font/woff2', 30 * 86400);
          if (['icon', 'icon.png', 'photo', 'manifest.json'].includes(path)) {
            const look = await inside.face(token.hash, path.split('.')[0], request.headers.get('Cookie') ?? ''); if (!look) return nothing(); // the picture that was chosen, or else ours
            if (path === 'manifest.json') return Response.json({ name: look.name, short_name: look.name, start_url: './', display: 'standalone', background_color: '#eef6fa', theme_color: '#ffffff', icons: [{ src: 'icon', sizes: 'any' }, { src: 'icon.png', sizes: look.own ? '256x256' : '180x180' }] }, { headers: GUARD });
            if (look.data) return kept(Uint8Array.from(atob(look.data), (c) => c.charCodeAt(0)), look.type, 600);
            return path === 'icon' ? kept(LOGO, 'image/svg+xml', 600) : path === 'icon.png' ? kept(ICON, 'image/png', 600) : nothing();
          }
        }
        if (!path.startsWith('api/') || !['GET', 'POST'].includes(request.method)) return nothing();
        const r = await inside.fetch(request);
        if (r.status === 101) return r;
        if (path === 'api/back' && r.ok) ctx.waitUntil(goneBack(env)); // what the browsers hold is from after that moment
        const out = new Response(r.body, r);
        for (const [k, v] of Object.entries(GUARD)) out.headers.set(k, v);
        return out;
      }
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
      const r = await inside.fetch(request);
      if (r.status === 101) return r;
      const out = new Response(r.body, r);
      for (const [k, v] of Object.entries({ 'Cache-Control': 'no-store', ...CORS })) out.headers.set(k, v);
      return out;
    } catch (e) {
      console.error('entrance', e.message);
      // Cloudflare's share of the day is used up: those who know a URL are told when to come back, so that devices wait.
      if (isQuota(e)) { const retry = untilReset(); return Response.json({ error: 'the share of the day is used up', retry }, { status: 503, headers: { 'Retry-After': String(retry), 'Cache-Control': 'no-store', ...CORS } }); }
      return known ? Response.json({ error: 'something went wrong here' }, { status: 500, headers: { 'Cache-Control': 'no-store', ...CORS } }) : nothing();
    }
  },
  /** A mail to hubship+<something>@…: that something names an Automation. Everything else goes back to its sender. */
  async email(message, env) {
    const parts = []; let size = 0;
    for await (const part of message.raw) { parts.push(part); size += part.length; if (size > MAIL) break; } // the words come first, files after them
    if (!(await env.HUBSHIP.getByName('hubship').mail(message.to, await new Blob(parts).arrayBuffer()))) message.setReject('Address does not exist');
  },
};
