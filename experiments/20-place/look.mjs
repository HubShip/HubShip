// node look.mjs <scene> <file.png>   Opens the demo in the real Chrome, presses the button once, and takes a picture.
import { fork } from 'node:child_process';
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../package.json', import.meta.url))('playwright-core');
const [scene, file] = process.argv.slice(2);
const demo = fork(new URL('demo.mjs', import.meta.url), [scene], { env: { ...process.env, DEMO_READY: '1', PORT: '0' }, stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
const page = await new Promise((ok, no) => { demo.once('message', ok); demo.once('exit', () => no(new Error('the demo ended'))); });
const chrome = await chromium.launch({ channel: 'chrome' }), tab = await chrome.newPage({ viewport: { width: 1180, height: 760 } }), errors = [];
tab.on('pageerror', (e) => errors.push(e.message)); tab.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('favicon') && !m.text().includes('404')) errors.push(m.text()); });
await tab.goto(`${page}#${scene}`); await tab.waitForTimeout(Number(process.env.WAIT ?? 12) * 1000);
await tab.click('#f button'); await tab.waitForTimeout(1500);
console.log(scene, '|', await tab.textContent('#said'), '|', await tab.textContent('#count'), '| notices', (await tab.locator('#log tr').count()), errors.length ? `ERRORS ${errors}` : '');
await tab.screenshot({ path: file }); await chrome.close(); demo.kill('SIGTERM');
process.exit(errors.length ? 1 : 0);
