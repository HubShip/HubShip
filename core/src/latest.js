// Is there a newer version? The newest is the number in version.json on the main branch of the repository that this
// was deployed from (LATEST, in the settings file). The product only reads the number and tells: it installs nothing.
// What gets installed is whatever the owner's fork or clone holds, when the owner brings it up to date.
const parse = (v) => { const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v ?? ''); return m ? m.slice(1).map(Number) : null; };
export const compare = (a, b) => { const x = parse(a), y = parse(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };

export async function fetchNews(env, current) {
  if (!env.LATEST) return { known: false, why: 'not told where the newest version is read from' };
  try {
    const r = await fetch(String(env.LATEST), { redirect: 'manual' }); // a redirect is not followed: it counts as no answer
    if (!r.ok) throw new Error('the repository did not answer');
    const text = await r.text();
    if (text.length > 10_000) throw new Error('the version file is too large');
    const { version } = JSON.parse(text);
    if (!parse(version)) throw new Error('the version file holds no version');
    return { known: true, waiting: parse(current) && compare(version, current) > 0 ? [{ version }] : [] };
  } catch (e) { return { known: false, why: e.message }; }
}
