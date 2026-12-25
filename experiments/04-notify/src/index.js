// The entrance: a page to subscribe from, and the few requests it makes. No keys: do not put it on the internet.
import { Owner } from './owner.js';
import { standardExample } from './webpush.js';

export { Owner };

const PAGE = `<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>知らせの確かめ</title>
<h1>知らせの確かめ</h1>
<p><button id="on">この端末で知らせを受け取る</button> <button id="go" disabled>試しに送る</button></p>
<pre id="log"></pre>
<script>
const log = (t) => { document.getElementById('log').textContent += t + '\\n'; };
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
document.getElementById('on').onclick = async () => {
  try {
    const registration = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    if (await Notification.requestPermission() !== 'granted') return log('知らせが許可されませんでした');
    const key = await (await fetch('/key')).text();
    const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
    const answer = await (await fetch('/subscribe', { method: 'POST', body: JSON.stringify(subscription) })).json();
    log('登録: ' + new URL(subscription.endpoint).host + ' ' + JSON.stringify(answer));
    document.getElementById('go').disabled = !answer.ok;
  } catch (e) { log('失敗: ' + e.message); }
};
document.getElementById('go').onclick = async () => {
  const answer = await fetch('/notify', { method: 'POST', body: JSON.stringify({ title: '確かめ', body: new Date().toLocaleTimeString() + ' に送りました' }) });
  log('送った結果: ' + JSON.stringify(await answer.json()));
};
</script>`;

// Runs in the browser, in the background, even when the page is closed.
const SERVICE_WORKER = `self.addEventListener('push', (event) => {
  const message = event.data ? event.data.json() : { title: '知らせ', body: '' };
  event.waitUntil(self.registration.showNotification(message.title, { body: message.body }));
});`;

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const owner = env.OWNER.getByName('owner');
    if (request.method === 'GET') {
      if (pathname === '/') return new Response(PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      if (pathname === '/sw.js') return new Response(SERVICE_WORKER, { headers: { 'Content-Type': 'text/javascript; charset=utf-8' } });
      if (pathname === '/key') return new Response(await owner.publicKey());
      if (pathname === '/selftest') return Response.json({ standardExample: await standardExample() });
    }
    if (request.method === 'POST') {
      if (pathname === '/subscribe') return Response.json(await owner.subscribe(await request.json()));
      if (pathname === '/notify') return Response.json(await owner.notify(await request.json()));
    }
    return new Response('not found', { status: 404 });
  },
};
