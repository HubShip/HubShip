// A trial: a page that is a device. Opened at /<key>/screen in any browser (a tablet on the wall), it stays connected
// with the key of its address and shows whatever a Board puts on that device, large. Nothing has to be written, and
// no other computer has to hand the page out. It says no more of itself than any device does, and can see no more.
// Like screen/app.js it is handed to the browser as text, so nothing outside this one function can be used in it.
export function board() {
  const ja = (navigator.language || 'en').startsWith('ja'), root = document.getElementById('app'), PATIENCE = 20_000;
  const say = ja ? { wait: 'つないでいます', none: 'まだ、出すものがありません。「見せる」で、このデバイスを対象にすると、ここに出ます。', gone: 'つながっていません。最後に変わったとき: ', since: '最後に変わったとき: ', twin: 'ほかの所で、同じ URL が開かれています。画面ごとに、デバイスを足してください。', refused: '開けません。デバイス用の URL が再生成されたか、デバイスが消されています。' }
    : { wait: 'Connecting', none: 'Nothing to show yet. Name this device under "Show", and it appears here.', gone: 'Not connected. Last changed: ', since: 'Last changed: ', twin: 'The same URL is open somewhere else. Add one device for each screen.', refused: 'This cannot be opened: the Device URL was regenerated, or the device removed.' };
  document.documentElement.lang = ja ? 'ja' : 'en'; document.body.className = 'board'; document.title = 'HubShip';
  const boards = {}, main = document.createElement('main'), line = document.createElement('p'); line.textContent = say.wait; root.append(main, line);
  const number = (v) => (typeof v === 'number' ? v.toLocaleString(document.documentElement.lang, { maximumFractionDigits: 2 }) : '\u2014');
  let ws, every = 60, beat, watch, wait = 1, msg = 0, changed = null, opened = false, failed = 0;
  const when = () => (changed ? changed.toLocaleTimeString(document.documentElement.lang, { hour: '2-digit', minute: '2-digit' }) : '\u2014');
  function draw() {
    main.replaceChildren(...Object.entries(boards).map(([name, rows]) => {
      const s = document.createElement('section'), h = document.createElement('h1'), t = document.createElement('table'); h.textContent = name;
      for (const [label, value] of rows ?? []) { const r = t.insertRow(); r.insertCell().textContent = label; r.insertCell().textContent = number(value); }
      s.append(h, t); return s;
    }));
    line.textContent = Object.keys(boards).length ? say.since + when() : say.none;
  }
  function tell(more) {
    if (ws.readyState !== 1) return;
    ws.send(JSON.stringify({ msg: ++msg, ...more })); clearTimeout(watch); watch = setTimeout(() => ws.close(), PATIENCE);
    clearTimeout(beat); beat = setTimeout(tell, every * 1000);
  }
  function connect() {
    opened = false; ws = new WebSocket(location.href.replace(/^http/, 'ws').replace(/\/screen.*$/, '')); const mine = ws;
    ws.onopen = () => { opened = true; failed = 0; wait = 1; tell({ state: { fw: 'screen page' } }); };
    ws.onmessage = ({ data }) => {
      const m = JSON.parse(data); if (m.msg !== undefined) clearTimeout(watch);
      if (m.every > 0 && m.every !== every) { every = m.every; clearTimeout(beat); beat = setTimeout(tell, every * 1000); }
      if (m.show) { for (const [k, v] of Object.entries(m.show)) if (v === null) delete boards[k]; else boards[k] = v; changed = new Date(); }
      if (m.show || m.msg !== undefined) draw();
    };
    ws.onclose = ({ code }) => {
      if (ws !== mine) return;
      clearTimeout(beat); clearTimeout(watch); if (!opened) failed++;
      // The newest line of a key wins (4000): one that came back at once would cut the other off in turn.
      const next = code === 4000 ? 300 : failed >= 5 ? 3600 : wait * (0.5 + Math.random()); wait = Math.min(wait * 2, 300);
      line.textContent = code === 4000 ? say.twin : code === 4001 || failed >= 5 ? say.refused : say.gone + when();
      setTimeout(connect, next * 1000);
    };
  }
  connect();
}
