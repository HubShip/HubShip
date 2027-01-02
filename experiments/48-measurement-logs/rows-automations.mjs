// rows read and written when an Automation waits for the end of a log: none, "since it began", "no data for". 40 pieces, one a second
import { post, sleep, start, stopAll } from './test/local.mjs';
const one = async (name, when) => {
  const s = await start(), hub = await s.open(), take = async () => { const r = (await hub.call('debug/take', {})).data; return `read ${r.read}, written ${r.written}`; }; await hub.call('debug/take', {});
  const d = (await post(hub.connect, { id: 'x' })).data.url; if (when) await hub.call('automations', { name, when: { on: 'log', ...when }, then: [{ do: 'notify', text: 'x' }] }); await sleep(1500); await take();
  const { log } = (await post(`${d}/logs/x`, { fields: ['a'] })).data, out = [`beginning: ${await take()}`]; for (let i = 0; i < 40; i++) { await post(`${d}/logs/x/${log}`, { data: `${i},1` }); await sleep(1000); } out.push(`40 pieces: ${await take()}`);
  await post(`${d}/logs/x/${log}`, { end: true }); out.push(`its end: ${await take()}`); console.log(`${name}: ${out.join('; ')}`);
};
await Promise.all([one('no Automation'), one('only when it is said', {}), one('within 0.5 minutes', { within: 0.5 }), one('no data for 0.2 minutes', { silent: 0.2 })]); stopAll(); process.exit(0);
