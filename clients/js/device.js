// A device's side of the conversation, for anything that runs JavaScript (a browser, Node, a small computer).
// It needs nothing but WebSocket and fetch. The whole agreement with the hub is in this one file:
//
//   const device = new Device('wss://<address>/<key>');     // or https://… to visit now and then
//   device.onMeasure(() => ({ temp: 21.5 }));                // asked for once every "every" seconds
//   device.onDesired((want) => { … });                       // what this device should be like
//   device.onCommand('open', async (args) => { …; return 'ok'; });   // one instruction; carried out once
//   device.onShow((boards) => { … });                        // what to show: { name: [[label, value], …] }
//   device.onFile('image', async (bytes) => { … });          // a file it should have; told as its State "image" when this is through
//   device.state({ door: 'closed' });                        // what the device is like now (only what changed is needed)
//   device.measured({ temp: 21.5 });                         // values, whenever you like
//   device.event('press', { long: true });                   // something that happened
//   device.start();
//
//   const c1 = device.behind('c1');                          // a relay: c1 has the same calls, and speaks through this one
//
// Nothing is let go of before the hub has said that it is safe: a value until it is written down ("kept"), an Event
// until the message with it was answered. So a line that drops, or a hub that is replaced, loses nothing.

// What a device says it is. On an address of Cloudflare's own (workers.dev) a client that says nothing, or the name of
// the tool it was made with, may be turned away before the hub is asked (Cloudflare's error 1010).
export const NAME = 'HubShip-js/0.0.0';
// Cloudflare itself may answer before the hub is asked, and then not in the hub's words. 429 with no time to wait in
// it: the free requests of the day are used up (its error 1027), and they come back at 00:00 UTC. 403: it took the
// client for something it does not let in (1010). Neither gets better in a minute: come back in an hour.
const before = (status, told) => (told.retry ? null : status === 429 ? 'the free requests of the day are used up (Cloudflare 1027)' : status === 403 ? 'Cloudflare did not let this client in (1010)' : null);
const MOST = 1000, AT_ONCE = 200, PATIENCE = 20; // values held; values in one message; seconds to wait for an answer
const now = () => Date.now() / 1000, FILE = /^x[0-9a-f]{32}$/;

class Side {
  boot = Math.floor(Math.random() * 1e9); every = 60; desired = {}; boards = {};
  #rows = []; #n = 0; #heard = 0; #events = []; #e = 0; #done = []; #state = {}; #told = {}; #seen = new Set(); #ahead = 0;
  #files = new Map(); #failed = new Map(); #getting = false;
  #measure = null; #handlers = new Map(); #onDesired = () => {}; #onShow = () => {}; #can = null; #canTold = null;
  constructor(log = () => {}) { this.log = log; }

  onMeasure(fn) { this.#measure = fn; return this; }
  onDesired(fn) { this.#onDesired = fn; return this; }
  onCommand(name, fn) { this.#handlers.set(name, fn); return this; }
  onShow(fn) { this.#onShow = fn; return this; }
  onFile(key, fn) { this.#files.set(key, fn); return this; }
  state(parts) { Object.assign(this.#state, parts); return this; }
  /** A trial: what can be operated on this device, now. Say it again whenever it has changed. */
  can(list) { this.#can = list; return this; }
  measured(values) { this.#rows.push({ n: ++this.#n, t: now(), values }); if (this.#rows.length > MOST) this.#rows.shift(); return this; }
  event(type, data) { this.#events.push({ type, id: ++this.#e, t: now(), ...(data === undefined ? {} : { data }) }); if (this.#events.length > 100) this.#events.shift(); return this; }

  /** Before the pace's message: what is there to measure? */
  async measure() { try { const v = await this.#measure?.(); if (v) this.measured(v); } catch (e) { this.log('measure', e); } }
  /** Fetches what it should have and does not have yet. What went wrong is tried again, later each time. Returns true
   *  if something came: then this is asked once more, as it may be told something else by now. */
  async files(get) {
    if (this.#getting) return false;
    let got = false; this.#getting = true;
    for (const [key, fn] of this.#files) {
      const id = this.desired[key], failed = this.#failed.get(key)?.id === id ? this.#failed.get(key) : null;
      if (!FILE.test(id) || id === this.#state[key] || now() < failed?.next) continue;
      try { await fn(await get(id), id); this.state({ [key]: id }); this.#failed.delete(key); got = true; } catch (e) { const wait = Math.min(3600, failed ? failed.wait * 2 : 60); this.#failed.set(key, { id, wait, next: now() + wait }); this.log('file', key, e); }
    }
    this.#getting = false; return got;
  }
  /** A new line, or a hub that may have forgotten: say all of the State once more, and what was never answered. */
  again() { this.#told = {}; this.#canTold = null; }
  /** What goes out next. sent: what may be let go of when this message is answered. */
  message(msg) {
    const t = now(), m = { msg }, ago = (x) => Math.round((t - x) * 10) / 10;
    const rows = this.#rows.filter((r) => r.n > this.#heard).slice(0, AT_ONCE);
    if (rows.length) {
      const names = [...new Set(rows.flatMap((r) => Object.keys(r.values)))];
      Object.assign(m, { boot: this.boot, n: rows[0].n, have: this.#rows[0].n, rows: { ago: rows.map((r) => ago(r.t)), ...Object.fromEntries(names.map((k) => [k, rows.map((r) => r.values[k] ?? null)])) } });
      if (this.#rows.length > MOST * 0.8) m.full = true;
    }
    const state = Object.fromEntries(Object.entries(this.#state).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(this.#told[k])));
    if (Object.keys(state).length) m.state = state;
    if (this.#events.length) { m.boot = this.boot; m.events = this.#events.slice(0, 20).map(({ t: at, ...e }) => ({ ...e, ago: ago(at) })); }
    if (this.#done.length) m.done = this.#done.slice(0, 20);
    if (this.#can && JSON.stringify(this.#can) !== this.#canTold) m.can = this.#can;
    this.sent = { msg, state: structuredClone(state), events: m.events?.length ?? 0, done: m.done?.length ?? 0, can: m.can ? JSON.stringify(m.can) : null };
    return m;
  }
  /** What came back. Returns true if something should be sent at once. */
  async take(m) {
    let more = false;
    if (this.sent && m.msg === this.sent.msg) { Object.assign(this.#told, this.sent.state); if (this.sent.can) this.#canTold = this.sent.can; this.#events.splice(0, this.sent.events); this.#done.splice(0, this.sent.done); this.sent = null; more = this.#events.length > 0 || this.#done.length > 0; }
    if (typeof m.ack === 'number') { // the hub's word counts, also when it goes back: then it has forgotten what it only heard
      const back = m.ack < this.#heard; this.#heard = m.ack;
      if (typeof m.kept === 'number') this.#rows = this.#rows.filter((r) => r.n > m.kept);
      more ||= back || this.#rows.some((r) => r.n > this.#heard);
    }
    if (typeof m.time === 'number') this.#ahead = now() - m.time; // by how much the clock here is ahead
    if (typeof m.every === 'number' && m.every > 0) this.every = m.every;
    if (m.desired) {
      // A device that has just made itself what was asked for says so at once: whoever asked is waiting to see it.
      // Only when something else is asked for than before: the same thing heard again (every visit brings it) hurries nothing.
      const fresh = JSON.stringify(m.desired) !== JSON.stringify(this.desired), was = JSON.stringify(this.#state);
      this.desired = m.desired; try { await this.#onDesired(m.desired); } catch (e) { this.log('desired', e); }
      if (fresh && JSON.stringify(this.#state) !== was) more = true;
    }
    if (m.show) { for (const [k, v] of Object.entries(m.show)) if (v === null) delete this.boards[k]; else this.boards[k] = v; try { await this.#onShow(this.boards); } catch (e) { this.log('show', e); } }
    for (const c of m.commands ?? []) {
      // The same Command may arrive twice (the line dropped before the answer got through): act once.
      if (this.#seen.has(c.id)) { if (!this.#done.some((d) => d.id === c.id)) this.#done.push({ id: c.id }); more = true; continue; }
      this.#seen.add(c.id); if (this.#seen.size > 200) this.#seen.delete(this.#seen.values().next().value);
      if (c.expires < now() - this.#ahead) continue; // too late to mean anything
      let result;
      try { result = await (this.#handlers.get(c.name) ?? (() => 'no such command'))(c.args); } catch (e) { result = `failed: ${e.message}`; }
      this.#done.push(result === undefined ? { id: c.id } : { id: c.id, result }); more = true;
    }
    return more;
  }
}

export class Device extends Side {
  #address; #road; #ws = null; #timer = null; #watch = null; #stopped = true; #wait = 1; #taken = 0; #since = 0; #msg = 0; #busy = false; #behind = new Map(); #shut = 0;
  #socket; #fetch;
  constructor(address, { WebSocket = globalThis.WebSocket, fetch = globalThis.fetch.bind(globalThis), log = () => {} } = {}) {
    super(log);
    if (!/^(wss?|https?):\/\//.test(address)) throw new Error('the address starts with wss:// or https://');
    this.#address = address; this.#road = address.startsWith('ws') ? 'connected' : 'visits';
    this.#socket = WebSocket; this.#fetch = fetch;
  }
  /** A device that has no line of its own and speaks through this one. The hub knows it by this name. */
  behind(name) { if (!this.#behind.has(name)) this.#behind.set(name, new Side(this.log)); return this.#behind.get(name); }

  /** A file of the hub, as bytes. */
  async file(id) { const r = await this.#fetch(`${this.#address.replace(/^ws/, 'http')}/${id}`); if (!r.ok) throw new Error(`no such file (${r.status})`); return new Uint8Array(await r.arrayBuffer()); }
  async #files() { let got = false; for (const s of [this, ...this.#behind.values()]) while (await s.files((id) => this.file(id))) got = true; return got; }

  start() { if (this.#stopped) { this.#stopped = false; if (this.#road === 'connected') this.#connect(); else this.#visit(); } return this; }
  stop() { this.#stopped = true; clearTimeout(this.#timer); clearTimeout(this.#watch); try { this.#ws?.close(1000); } catch { /* not open */ } }
  /** Sends now, without waiting for the pace. For something that should not wait (a button, an alarm). */
  flush() { if (this.#stopped) return; if (this.#road === 'connected') this.#say(); else if (!this.#busy) { clearTimeout(this.#timer); this.#visit(false); } }

  #compose() {
    const m = this.message(++this.#msg);
    for (const [name, side] of this.#behind) (m.from ??= {})[name] = side.message(this.#msg);
    return JSON.stringify(m);
  }
  async #heard(m) { let more = await this.take(m); for (const [name, inner] of Object.entries(m.from ?? {})) if (await this.#behind.get(name)?.take({ time: m.time, ...inner })) more = true; return more; }
  async #measureAll() { await this.measure(); for (const s of this.#behind.values()) await s.measure(); }

  // ---- connected ----
  #connect() {
    const ws = this.#ws = new this.#socket(this.#address); let opened = false;
    ws.onopen = () => { opened = true; this.#wait = 1; this.#shut = 0; this.#since = now(); this.again(); for (const s of this.#behind.values()) s.again(); this.log('connected'); this.#beat(); };
    ws.onmessage = async (e) => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      const pace = this.every;
      if (m.msg !== undefined) clearTimeout(this.#watch);
      const more = await this.#heard(m);
      if (this.#ws !== ws || this.#stopped) return;
      if (this.every !== pace) { clearTimeout(this.#timer); this.#timer = setTimeout(() => this.#beat(), this.every * 1000); } // a new pace holds from now on
      if (more) this.#say();
      if (await this.#files()) this.flush();
    };
    ws.onerror = () => {};
    ws.onclose = async (e) => {
      if (this.#ws !== ws) return;
      this.#ws = null; clearTimeout(this.#timer); clearTimeout(this.#watch);
      if (this.#stopped) return;
      // A line that does not open says nothing of why. After three in a row, ask once in plain HTTP: if it is Cloudflare
      // that answers (see "before"), the line is left alone for an hour.
      let why = null; this.#shut = opened ? 0 : this.#shut + 1;
      if (this.#shut >= 3) {
        const r = await this.#fetch(this.#address.replace(/^ws/, 'http'), { headers: { 'User-Agent': NAME }, signal: AbortSignal.timeout(PATIENCE * 1000) }).catch(() => null);
        why = r && before(r.status, await r.json().catch(() => ({})));
        if (this.#stopped || this.#ws) return;
        if (why) this.log(why);
      }
      // 4000: the hub keeps one line for a key, the newest, and another came. If that is a second device with the same
      // key, to come back at once would cut that one off in turn, and so on for ever: stay away a minute, and twice as
      // long each time. A line that held for an hour before it was taken begins anew.
      if (e.code === 4000) { this.#taken = now() - this.#since > 3600 ? 60 : Math.min(this.#taken * 2 || 60, 3600); this.#wait = this.#taken; this.log('another line came with this key'); }
      const wait = why ? 3600 * (1 + Math.random() / 5) : this.#wait * (0.5 + Math.random()); // later each time, and never all devices at the same moment
      this.#wait = Math.min(this.#wait * 2, 300);
      this.log('line dropped', e.code, 'back in', Math.round(wait), 's');
      this.#timer = setTimeout(() => this.#connect(), wait * 1000);
    };
  }
  #say() {
    const ws = this.#ws; if (ws?.readyState !== 1) return;
    ws.send(this.#compose());
    // No answer: the line is dead without a word. Do not wait for the operating system to notice.
    clearTimeout(this.#watch); this.#watch = setTimeout(() => { if (this.#ws === ws) { this.log('no answer'); const gone = ws.onclose; ws.onclose = null; try { ws.close(); } catch { /* gone */ } gone({ code: 0 }); } }, PATIENCE * 1000);
  }
  async #beat() {
    const ws = this.#ws; await this.#measureAll(); if (this.#ws !== ws || this.#stopped) return;
    this.#say(); clearTimeout(this.#timer); this.#timer = setTimeout(() => this.#beat(), this.every * 1000);
  }

  // ---- a visit now and then ----
  async #visit(pace = true) {
    this.#busy = true; let next = this.every;
    if (pace) await this.#measureAll();
    try {
      const r = await this.#fetch(this.#address, { method: 'POST', headers: { 'User-Agent': NAME }, body: this.#compose(), signal: AbortSignal.timeout(PATIENCE * 1000) });
      if (r.ok) next = [await this.#heard(await r.json()), await this.#files()].some(Boolean) ? 0 : this.every; // "done" is told without waiting for the pace
      else { const told = await r.json().catch(() => ({})), why = before(r.status, told); next = Math.max(this.every, Number(told.retry) || (r.status === 503 || why ? 3600 : 0)); this.log(why ?? (r.status === 503 ? 'the day is used up' : 'refused'), r.status, 'back in', next, 's'); }
    } catch (e) { this.log('no answer', e.cause?.code ?? e.message); this.again(); }
    this.#busy = false;
    if (!this.#stopped) this.#timer = setTimeout(() => this.#visit(next > 0), next * 1000);
  }
}

/** A device that has no key of its own yet, with a key that lets many join. chip: something that stays the same for this
 *  very device. Resolves to { key, wait }: keep the key; wait: a person still has to say yes. Or null: not let in. */
export async function join(address, { chip, name, fetch = globalThis.fetch.bind(globalThis) }) {
  const r = await fetch(address.replace(/^ws/, 'http'), { method: 'POST', body: JSON.stringify({ chip, name }) });
  return r.ok ? r.json() : null;
}
