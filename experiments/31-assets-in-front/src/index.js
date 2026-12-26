// Check 31: which requests start the Worker, when still files stand in front of it.
// Every answer that this code gives carries "x-ran: worker". An answer without it was given without starting the Worker.
export default {
  async fetch(request, env) {
    const url = new URL(request.url), ran = { 'x-ran': 'worker' };
    if (url.pathname.startsWith(`/k/${env.CHECK_KEY}/`)) return Response.json({ ok: true }, { headers: ran });
    return Response.json({ error: 'not found' }, { status: 404, headers: ran });
  },
};
