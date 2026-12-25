// The one-Object hub of check 20 for pytest: one line of JSON in, one out. "lan": reachable from the local network too.
//   → {"ready":true,"http":"http://…"}    ← {"call":"add","name":"x"}    → what the hub answered
import { networkInterfaces } from 'node:os';
import { createInterface } from 'node:readline';
import { hub } from '../20-place/hub.mjs';
const lan = process.argv[2] === 'lan', { mf, page, owner } = await hub(0, lan ? '0.0.0.0' : '127.0.0.1');
const host = lan ? Object.values(networkInterfaces()).flat().find((i) => i.family === 'IPv4' && !i.internal)?.address : '127.0.0.1';
console.log(JSON.stringify({ ready: true, http: `http://${host}:${new URL(page).port}` }));
for await (const line of createInterface({ input: process.stdin })) { const { call, ...a } = JSON.parse(line); console.log(JSON.stringify(await owner(call, a))); }
await mf.dispose();
process.exit(0);
