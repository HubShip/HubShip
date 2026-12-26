// Check 31: which requests start the Worker, when still files stand in front of it.
// Every answer that this code gives carries "x-ran: worker". An answer without it was given without starting the Worker.
export default {
  async fetch(request, env) {
    const url = new URL(request.url), ran = { 'x-ran': 'worker' };
    if (url.pathname.startsWith(`/k/${env.CHECK_KEY}/`)) {
      if (request.headers.get('Upgrade') === 'websocket') { // a line that stays open, behind the same head
        const [mine, theirs] = Object.values(new WebSocketPair());
        mine.accept(); mine.send('hello'); mine.addEventListener('message', (e) => mine.send(`heard ${e.data}`));
        return new Response(null, { status: 101, webSocket: theirs });
      }
      return Response.json({ ok: true }, { headers: ran });
    }
    // SAME: the code hands the request on to the still files, so that its "not found" is the very one given outside the head.
    if (env.SAME === '1') return env.ASSETS.fetch(request);
    return Response.json({ error: 'not found' }, { status: 404, headers: ran });
  },
};
