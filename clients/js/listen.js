// A trial: a program of one's own that hears what changes in a place, instead of asking again and again. For anything
// that runs JavaScript. The key is one for a program (not a device's), and may be one that only looks.
//
//   const listener = new Listener('wss://<address>/<key>');
//   listener.onAll((devices) => { … });     // everything, as it is now: at the start, and again after every gap
//   listener.onChange((m) => { … });        // { device, dataset, name, t, v }, { device, state } or { device, online }
//   listener.onEnd((why) => { … });         // the key was changed or taken away: it does not come back
//   listener.start();                       // and stop()
//
// What happens while the line is down does not reach it. So the line is opened first and everything is read then, once:
// what comes in between is kept back and told after it, and nothing is missed. Each opening uses two requests of the
// day; listening uses none.
const PING = 50, PATIENCE = 20;

export class Listener {
  #address; #socket; #fetch; #ws = null; #timer; #watch; #stopped = true; #wait = 1; #all = () => {}; #change = () => {}; #end = () => {};
  constructor(address, { WebSocket = globalThis.WebSocket, fetch = globalThis.fetch.bind(globalThis), log = () => {}, ping = PING, patience = PATIENCE } = {}) {
    this.#address = address.replace(/\/$/, '').replace(/^http/, 'ws'); this.#socket = WebSocket; this.#fetch = fetch; this.log = log; this.ping = ping; this.patience = patience;
  }
  onAll(fn) { this.#all = fn; return this; }
  onChange(fn) { this.#change = fn; return this; }
  onEnd(fn) { this.#end = fn; return this; }
  start() { if (this.#stopped) { this.#stopped = false; this.#open(); } return this; }
  stop() { this.#stopped = true; clearTimeout(this.#timer); clearTimeout(this.#watch); this.#watch = null; const ws = this.#ws; this.#ws = null; try { ws?.close(1000); } catch { /* not open */ } }

  async #tell(fn, ...a) { try { await fn(...a); } catch (e) { this.log('in your own function', e); } } // a mistake there does not take the line down
  #open() {
    const ws = this.#ws = new this.#socket(`${this.#address}/live`); let kept = [], opened = false;
    ws.onopen = async () => {
      opened = true; this.log('connected'); this.#beat(ws);
      const { status, all } = await this.#read(); if (this.#ws !== ws) return;
      if (status !== 200) { this.log('could not read', status); this.#drop(ws, status === 404 ? 4001 : 0, Number(all?.retry) || 0); return; }
      this.#wait = 1; await this.#tell(this.#all, all.devices);
      while (kept.length) { if (this.#ws !== ws) return; await this.#tell(this.#change, kept.shift()); }
      kept = null;
    };
    ws.onmessage = ({ data }) => {
      clearTimeout(this.#watch); this.#watch = null; if (data === 'pong' || this.#ws !== ws) return;
      let m; try { m = JSON.parse(data); } catch { return; }
      if (kept) kept.push(m); else this.#tell(this.#change, m);
    };
    ws.onerror = () => {}; 
    // A line that does not open says nothing of why. The key may have been changed while no line was open: ask in plain HTTP.
    ws.onclose = async (e) => { if (opened || this.#ws !== ws) { this.#drop(ws, e.code); return; } const { status, all } = await this.#read(); this.#drop(ws, status === 404 ? 4001 : e.code, Number(all?.retry) || 0); };
  }
  async #read() {
    const r = await this.#fetch(`${this.#address.replace(/^ws/, 'http')}/devices`, { signal: AbortSignal.timeout(this.patience * 1000) }).catch(() => null), all = await r?.json().catch(() => null);
    return { status: r?.ok && !all?.devices ? 0 : (r?.status ?? 0), all };
  }
  #drop(ws, code, atLeast = 0) {
    if (this.#ws !== ws) return;
    this.#ws = null; clearTimeout(this.#timer); clearTimeout(this.#watch); this.#watch = null; try { ws.close(); } catch { /* gone */ }
    if (code === 4001) { this.#stopped = true; this.log('the key is not good any more'); this.#tell(this.#end, 'key'); return; }
    const wait = Math.max(atLeast, this.#wait * (0.5 + Math.random())); this.#wait = Math.min(this.#wait * 2, 300); // later each time, and not all at the same moment
    this.log('line dropped', code, 'back in', Math.round(wait), 's'); this.#timer = setTimeout(() => this.#open(), wait * 1000);
  }
  /** A line can be dead without a word. "ping" is answered by Cloudflare itself: it wakes nothing, and is not billed. */
  #beat(ws) {
    if (this.#ws !== ws) return;
    ws.send('ping'); this.#watch ??= setTimeout(() => this.#drop(ws, 0), this.patience * 1000);
    this.#timer = setTimeout(() => this.#beat(ws), this.ping * 1000);
  }
}
