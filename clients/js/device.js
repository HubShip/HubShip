// The library of HubShip for JavaScript: Node.js 22 or later, and browsers. It needs nothing but fetch and WebSocket.
//
//   import { Device } from 'hubship';
//   const device = new Device({ url: 'https://<address>/<connection>', id: 'desk-pc' });
//   device.onSettings((s) => { … });                 // always all of them: replace what you had
//   device.onCommand('beep', async (args) => true);  // once, even if it arrives twice. false, or an error: it failed
//   device.controls({ settings: { light: { type: 'switch' }, level: { min: 0, max: 100 } } }); // what can be moved, for the console
//   device.start();                                  // first say what receives, then start
//   device.send('climate', { temp: 23.5 });          // a record. Held, with its time, until HubShip has it
//   device.change({ light: 'off' });                 // it was changed here: only what changed
//   device.report({ light: 'off', interval: 60 });   // this is how it is now: all of it
//   await device.sync();                             // true once all has been sent and received; false if it did not work
//   device.stop();
//
// Options besides url and id: model, version (shown on the page of the device), keep (where the device's own URL is
// kept: the path of a file, or false for nowhere), hold (the most records held while there is no connection),
// log (called with words when something happens; the URLs are never in them).
//
// How it speaks: it asks the connection URL for a URL of its own, and opens a WebSocket there. One message at a time
// goes out, and nothing is let go of before its answer is in. See docs/guide/protocol.md of HubShip.

export const NAME = 'HubShip-js/0.0.0'; // without a name of its own, Cloudflare may turn a program away (its error 1010)
const PATIENCE = 20, QUIET = 45, AT_ONCE = 200, REMEMBERED = 200; // seconds for an answer; seconds of silence before asking; records in a message; Commands remembered
const inNode = typeof process !== 'undefined' && !!process.versions?.node;
const mono = () => performance.now();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Cloudflare may answer before HubShip is asked, and then not in JSON. 429: what is free for today is used up (1027).
 *  403: it did not let this program in (1010). Neither gets better in a minute. */
const before = (status, text) => {
  try { JSON.parse(text); return null; } catch { return status === 429 ? 'what is free for today is used up (Cloudflare 1027)' : status === 403 ? 'Cloudflare did not let this program in (1010)' : null; }
};
class Trouble extends Error { constructor(words, { wait, refused } = {}) { super(words); Object.assign(this, { wait, refused }); } }

export class Device {
  #url; #id; #model; #version; #log; #hold; #keep; #WebSocket; #fetch;
  #own = null; #ownSince = 0; #refused = 0; #failures = 0; #ahead = null; // #ahead: the clock of HubShip, less mono()
  #records = []; #stamped = new Map(); #done = []; #change = {}; #report; #reported; #n = 0; #flying = null;
  #can; #told; #controls = null; // what can be moved, as text; what HubShip was told of it ('': something, but not on this URL)
  #onSettings = null; #handlers = new Map(); #settings; #given; #inbox = []; #seen = new Map(); #working = false;
  #run = 0; #line = null; #ready = false; #pause = null; #waiting = new Set(); #hurry;
  /** Records given up because there was no more room, or because HubShip said that they are not records. */
  dropped = 0;

  constructor({ url, id, model, version, keep, hold = 100_000, log = () => {}, WebSocket = globalThis.WebSocket, fetch = globalThis.fetch?.bind(globalThis), hurry = 1 } = {}) {
    if (!/^https?:\/\/[^/]+\/./.test(url ?? '')) throw new Error('url: the connection URL, https://<address>/<connection>');
    if (!WebSocket || !fetch) throw new Error('there is no WebSocket or fetch here: Node.js 22 or later is needed');
    this.#url = url; this.#id = id === undefined ? undefined : String(id); this.#model = model; this.#version = version;
    this.#log = log; this.#hold = hold; this.#WebSocket = WebSocket; this.#fetch = fetch; this.#hurry = hurry; // hurry: for tests, everything that waits waits so many times shorter
    this.#keep = place(id === undefined ? false : keep, `${url} ${id}`);
    const kept = this.#keep.read();
    if (kept) {
      // Another model or version than last time: connect anew, so that HubShip hears of it.
      if (kept.url && kept.model === model && kept.version === version) this.#own = kept.url;
      this.#told = kept.told; this.#seen = new Map((kept.seen ?? []).map(([n, ok]) => [n, ok === true])); // one that never came to its end failed
    }
  }

  onSettings(fn) { this.#onSettings = fn; return this; }
  onCommand(name, fn) { this.#handlers.set(name, fn); this.#describe(); return this; }
  /** What can be moved, and how: the console shows it as switches, sliders and buttons. Every Command that is received here
   *  (onCommand) is a button by itself; named here as well, it gets values to fill in, or none at all with null. */
  controls({ settings = {}, commands = {} } = {}) { this.#controls = structuredClone({ settings, commands }); this.#describe(); return this; }
  #describe() {
    const { settings = {}, commands = {} } = this.#controls ?? {}, buttons = Object.fromEntries([...this.#handlers.keys()].map((n) => [n, {}]));
    this.#can = this.#controls || this.#handlers.size ? JSON.stringify({ settings, commands: { ...buttons, ...commands } }) : undefined; this.#say();
  }

  /** True while the line is open and HubShip has answered on it. */
  get connected() { return this.#ready; }
  /** Records HubShip does not have yet. */
  get held() { return this.#records.length; }

  send(channel, data) {
    if (!channel || typeof channel !== 'string') throw new Error('send(channel, record)');
    this.#records.push({ channel, data: structuredClone(data), at: mono() });
    if (this.#records.length > this.#hold) {
      const at = this.#records.findIndex((r) => !this.#flying?.records?.includes(r)); // what is on its way may have arrived
      this.#records.splice(at, 1); this.dropped++; this.#log(`no more room: ${this.dropped} records dropped so far`);
    }
    this.#say();
  }
  change(items) {
    Object.assign(this.#change, structuredClone(items));
    if (this.#given) this.#given = this.#over(this.#given); // what comes from HubShip from now on is compared with this
    this.#say();
  }
  report(state) { this.#report = structuredClone(state); this.#say(); }

  start() { if (!this.#run) { const run = this.#run = Math.random(); this.#work(); this.#cycle(run); } return this; }
  stop() { this.#run = 0; this.#line?.end(); this.#pause?.end(); this.#settle(false); }

  /** Sends what there is, takes in what there is for this device, and waits for both. Also without start(). */
  async sync({ timeout = 30 } = {}) {
    const alone = !this.#run; if (alone) this.start(); else if (this.#pause?.short) this.#pause.end();
    let timer; const ok = await new Promise((done) => { this.#waiting.add(done); timer = setTimeout(() => { this.#waiting.delete(done); done(false); }, timeout * 1000); this.#idle(); });
    clearTimeout(timer); if (alone) this.stop();
    return ok;
  }
  #settle(ok) { for (const done of this.#waiting) done(ok); this.#waiting.clear(); }
  #idle() { if (this.#waiting.size && this.#ready && !this.#flying && !this.#working && !this.#inbox.length && this.#settings === undefined && !this.#next()) this.#settle(true); }

  // ---- connecting ----
  async #cycle(run) {
    while (this.#run === run) {
      let wait, short = true, served = false; const began = mono(); // short: only the network, so it may be tried earlier when somebody asks
      try {
        if (!this.#own) await this.#connect();
        if (this.#run !== run) return;
        served = await this.#open(run);
        if (this.#run !== run) return;
        if (!served) this.#take(await this.#ask(this.#own)); // a line that does not open does not say why: this does
        this.#failures = served && mono() - began > 30_000 ? 0 : this.#failures + 1;
      } catch (e) {
        if (this.#run !== run) return;
        this.#failures++; this.#log(e.message); wait = e.wait;
        if (e.refused) { // at once the first time, then after 1, 2, 4 … minutes. A URL that worked for ten minutes begins anew
          if (mono() - this.#ownSince > 600_000) this.#refused = 0;
          this.#own = null; this.#save();
          if (!this.#refused++) continue;
          wait = Math.min(60 * 2 ** (this.#refused - 2), 3600) * (1 + Math.random() / 4);
        }
        short = wait === undefined;
      }
      if (!served) this.#settle(false);
      wait ??= Math.min(2 ** (this.#failures - 1), 300) * (0.5 + Math.random() / 2); // never all devices at the same moment
      this.#log(`again in ${Math.ceil(wait)} s`);
      await new Promise((done) => { const timer = setTimeout(done, wait * 1000 / this.#hurry); this.#pause = { short, end: () => { clearTimeout(timer); done(); } }; });
      this.#pause = null;
    }
  }
  async #ask(url, body) {
    let r, text;
    try {
      r = await this.#fetch(url, { method: body ? 'POST' : 'GET', headers: { ...(inNode ? { 'User-Agent': NAME } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(Math.ceil(PATIENCE * 1000 / this.#hurry)) });
      text = await r.text();
    } catch (e) { throw new Trouble(`cannot reach HubShip (${e.cause?.code ?? e.name})`); }
    if (r.ok) try { return JSON.parse(text); } catch { throw new Trouble('what answered is not HubShip'); }
    const why = before(r.status, text); if (why) throw new Trouble(why, { wait: 3600 * (1 + Math.random()) });
    if (r.status === 404 || r.status === 405) throw new Trouble(`the ${body ? 'connection' : 'own'} URL was refused (${r.status})`, { refused: true }); // 405: not even the beginning of the URL is known
    throw new Trouble(`HubShip answered ${r.status}`);
  }
  async #connect() {
    const m = await this.#ask(this.#url, { id: this.#id, model: this.#model, version: this.#version });
    if (typeof m.url !== 'string') throw new Trouble('what answered is not HubShip');
    this.#own = m.url; this.#ownSince = mono(); if (this.#told !== undefined) this.#told = ''; this.#save(); this.#log('connected, and received a URL of its own');
    this.#take(m);
  }
  /** Opens the line, and comes back when it is gone. True if HubShip spoke on it. */
  #open(run) {
    return new Promise((gone) => {
      const url = this.#own.replace(/^http/, 'ws'), ws = this.#line = inNode ? new this.#WebSocket(url, { headers: { 'User-Agent': NAME } }) : new this.#WebSocket(url);
      const began = mono(); let served = false, over = false, heard = began, asked = Infinity;
      const end = ws.end = () => {
        if (over) return; over = true; clearInterval(watch); ws.onopen = ws.onmessage = ws.onclose = null;
        this.#line = null; this.#ready = false; this.#flying = null; try { ws.close(); } catch { /* not open */ } gone(served);
      };
      // A line can be dead without a word. After a while of silence, ask. Whatever is not answered in time: it is dead.
      const watch = setInterval(() => {
        const t = mono(), since = Math.min(served ? Infinity : began, this.#flying?.at ?? Infinity, asked), s = 1000 / this.#hurry;
        if (t - since > PATIENCE * s) { this.#log('no answer on the line'); end(); }
        else if (served && asked === Infinity && t - heard > QUIET * s) { asked = t; ws.send('ping'); }
      }, 1000 / this.#hurry);
      ws.onerror = () => {};
      ws.onclose = (e) => { if (served) this.#log(`the line dropped (${e.code})`); end(); };
      ws.onmessage = (e) => {
        if (this.#run !== run) return;
        heard = mono(); asked = Infinity; let m; try { m = JSON.parse(e.data); } catch { return; }
        if (!served) { served = this.#ready = true; this.#reported = undefined; this.#log('the line is open'); }
        this.#take(m); if (m.n !== undefined && m.n === this.#flying?.n) this.#answered(m);
        this.#say(); this.#idle();
      };
    });
  }

  // ---- what goes out ----
  /** The next message, or null if all has been said. */
  #next() {
    const m = {};
    if (this.#done.length) m.done = this.#done.slice();
    if (Object.keys(this.#change).length) m.change = { ...this.#change };
    if (this.#report !== undefined && !same(this.#report, this.#reported)) m.state = this.#report;
    if (this.#can !== this.#told) m.controls = JSON.parse(this.#can ?? '{}');
    if (Object.keys(m).length) return m;
    if (!this.#records.length) return null;
    const channel = this.#records[0].channel; return { channel, records: this.#records.filter((r) => r.channel === channel).slice(0, AT_ONCE) };
  }
  #say() {
    if (!this.#ready || this.#flying || this.#line?.readyState !== 1) return;
    const m = this.#next(); if (!m) return;
    this.#flying = { ...m, n: ++this.#n, at: mono(), can: this.#can };
    // A record gets its time once, and keeps it: sent a second time, it is still the same record.
    for (const r of m.records ?? []) if (!r.time) { const t = Math.max(Math.round(r.at + this.#ahead), (this.#stamped.get(r.channel) ?? 0) + 1); this.#stamped.set(r.channel, t); r.time = new Date(t).toISOString(); }
    this.#line.send(JSON.stringify({ n: this.#n, ...m, ...(m.records ? { records: m.records.map(({ time, data }) => ({ time, data })) } : {}) }));
  }
  #answered({ status = 200, error }) {
    const f = this.#flying; this.#flying = null;
    if (status >= 500 || status === 429) { this.#log(`HubShip answered ${status}`); this.#line.end(); return; } // it is held, and goes out on the next line
    if (status !== 200) { this.#log(`HubShip did not take it: ${error ?? status}`); this.dropped += f.records?.length ?? 0; }
    if (f.records) { const sent = new Set(f.records); this.#records = this.#records.filter((r) => !sent.has(r)); }
    if (f.done) this.#done.splice(0, f.done.length);
    for (const [k, v] of Object.entries(f.change ?? {})) if (same(v, this.#change[k])) delete this.#change[k];
    if (f.state !== undefined) this.#reported = f.state;
    if (f.controls) { this.#told = f.can; this.#save(); }
  }

  // ---- what comes in ----
  /** What was changed here and is still on its way will be the later one: it counts. */
  #over(settings) { const all = { ...settings, ...this.#change }; for (const k of Object.keys(all)) if (all[k] === null) delete all[k]; return all; }
  #take(m) {
    if (typeof m.time === 'string' && Date.parse(m.time)) this.#ahead = Date.parse(m.time) - mono();
    if (m.settings) { const all = this.#over(m.settings); if (same(all, this.#given)) this.#settings = undefined; else this.#settings = all; }
    for (const c of m.commands ?? []) {
      if (this.#inbox.some((x) => x.id === c.id) || this.#seen.get(c.id) === 'now') continue;
      if (this.#seen.has(c.id)) { if (!this.#done.some((d) => d.id === c.id)) this.#done.push({ id: c.id, ok: this.#seen.get(c.id) === true }); continue; } // done before: only say so
      this.#inbox.push(c);
    }
    this.#work();
  }
  /** Hands over what came, one thing after the other: the settings first. */
  async #work() {
    if (this.#working || !this.#run) return;
    this.#working = true;
    while (this.#run) {
      if (this.#settings !== undefined) {
        const s = this.#given = this.#over(this.#settings); this.#settings = undefined;
        try { await this.#onSettings?.(structuredClone(s)); } catch (e) { this.#log(`onSettings: ${e.message}`); }
      } else if (this.#inbox.length) {
        const c = this.#inbox.shift(); if (Date.parse(c.expires) < mono() + this.#ahead) continue; // too late to mean anything
        this.#seen.set(c.id, 'now'); while (this.#seen.size > REMEMBERED) this.#seen.delete(this.#seen.keys().next().value);
        this.#save(); let ok = false; // written down first: a Command that ends this program is not carried out again
        const fn = this.#handlers.get(c.name); if (!fn) this.#log(`no such Command here: ${c.name}`);
        try { ok = fn ? (await fn(c.args ?? {})) !== false : false; } catch (e) { this.#log(`${c.name}: ${e.message}`); }
        this.#seen.set(c.id, ok); this.#save(); this.#done.push({ id: c.id, ok }); this.#say();
      } else break;
    }
    this.#working = false; this.#idle();
  }
  #save() { this.#keep.write({ url: this.#own, model: this.#model, version: this.#version, told: this.#told, seen: [...this.#seen] }); }
}

/** Where the device's own URL survives a restart. Whoever can read it can speak as this device. */
function place(keep, what) {
  if (keep === false) return { read: () => null, write: () => {} };
  let h = 0xcbf29ce484222325n; for (const b of new TextEncoder().encode(what)) h = ((h ^ BigInt(b)) * 0x100000001b3n) & 0xffffffffffffffffn;
  const name = h.toString(16).padStart(16, '0');
  if (inNode) {
    const fs = process.getBuiltinModule('node:fs'), { homedir } = process.getBuiltinModule('node:os'), { join, dirname } = process.getBuiltinModule('node:path');
    const file = keep ?? join(homedir(), '.hubship', `${name}.json`);
    return {
      read: () => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } },
      write: (x) => { try { fs.mkdirSync(dirname(file), { recursive: true, mode: 0o700 }); fs.writeFileSync(`${file}.new`, JSON.stringify(x), { mode: 0o600 }); fs.renameSync(`${file}.new`, file); } catch { /* then it connects anew next time */ } },
    };
  }
  return { read: () => { try { return JSON.parse(localStorage.getItem(keep ?? `hubship ${name}`)); } catch { return null; } }, write: (x) => { try { localStorage.setItem(keep ?? `hubship ${name}`, JSON.stringify(x)); } catch { /* the same */ } } };
}
