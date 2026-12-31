// A trial (core/src/made.js), in a real browser (the Chrome on this machine, without a window): the screen of an
// installation that made its own keys. Opened from "/", used with no signing in, then with a manager's passkey, a
// viewer and a second manager invited by a link, and a new address. Skipped when there is no Chrome.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { sleep } from './local.mjs';

const CHROME = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
const skip = CHROME ? false : 'no Chrome on this machine';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), PORT = 8953, origin = `http://localhost:${PORT}`, store = mkdtempSync(join(tmpdir(), 'self-made-browser-'));
let child, browser, page, errors = [];

async function person() {
  const context = await browser.newContext({ locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }), p = await context.newPage();
  p.setDefaultTimeout(30_000);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/404|401/.test(m.text())) errors.push(m.text()); });
  p.on('dialog', (d) => d.accept());
  const cdp = await context.newCDPSession(p);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  return p;
}
before(async () => {
  if (skip) return;
  let log = '';
  child = spawn(process.execPath, [join(root, 'node_modules/.bin/wrangler'), 'dev', '--config', join(root, 'wrangler.jsonc'), '--port', String(PORT), '--inspector-port', String(PORT + 1000), '--persist-to', store, '--var', 'LOCAL:1', '--var', 'LATEST:http://127.0.0.1:9/nowhere'] /* no asking the real repository from a test */,
    { cwd: root, env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  child.stdout.on('data', (d) => { log += d; }); child.stderr.on('data', (d) => { log += d; });
  for (let i = 0; ; i++) {
    try { if ((await fetch(`${origin}/not-here`)).status === 404) break; } catch { /* not up yet */ }
    if (i > 360) throw new Error('the product did not start:\n' + log);
    await sleep(500);
  }
  browser = await chromium.launch({ executablePath: CHROME, headless: true });
  page = await person();
});
after(async () => {
  await browser?.close();
  if (child) { try { process.kill(-child.pid, 'SIGTERM'); } catch { /* gone */ } if (child.exitCode === null && child.signalCode === null) await new Promise((r) => child.on('exit', r)); }
  rmSync(store, { recursive: true, force: true });
});

const box = (title, p = page) => p.locator('section').filter({ has: p.getByRole('heading', { name: title, exact: true }) });
const press = (where, name) => where.getByRole('button', { name, exact: true }).click();
const all = async (p = page) => { const link = p.getByRole('navigation').getByRole('link', { name: '全体', exact: true }); await link.click(); await link.and(p.locator('.here')).waitFor(); };
/** Adds someone and returns the link that is shown once. */
async function invite(name, role) {
  const way = box('入り方');
  await way.getByLabel('名前', { exact: true }).fill(name);
  await way.getByRole('combobox', { name: '役', exact: true }).selectOption(role);
  const shown = page.locator('section.once pre'), before = await shown.count() ? await shown.innerText() : '';
  await press(way, '足す');
  let link = before;
  for (let i = 0; i < 100 && (link === before || !link.includes('#invite=')); i++) { await sleep(100); link = await shown.count() ? await shown.innerText() : ''; } // the box of the link before this one may still be there
  assert.match(link, /#invite=[\w-]{20,}$/); assert.notEqual(link, before);
  return link;
}

test('opened from "/": the screen, with its address shown as the key, and no signing in', { skip }, async () => {
  await page.goto(`${origin}/`);
  await page.getByRole('navigation').waitFor();
  assert.match(page.url(), new RegExp(`^${origin}/[\\w-]{43}/$`));
  const once = page.locator('section.once');
  assert.match(await once.innerText(), /このアドレスが、この画面の鍵です/);
  assert.equal(await once.locator('pre').innerText(), page.url());
  await all();
  assert.match(await box('入り方').innerText(), /いまは、だれもログインしません/);
  assert.equal((await fetch(`${origin}/`, { redirect: 'manual' })).status, 404, '"/" is closed once the screen was opened');
});

let viewerLink, managerLink;
test('a manager makes a passkey; then a viewer and a second manager are added, each with a link', { skip }, async () => {
  const way = box('入り方');
  await way.getByLabel('あなたの名前', { exact: true }).fill('葵');
  await press(way, '自分のパスキーを作る（これからは全員がログイン）');
  await way.getByRole('cell', { name: '葵', exact: true }).waitFor();
  assert.match(await way.innerText(), /全員が、自分のパスキーでログインします/);
  viewerLink = await invite('千代', 'viewer');
  managerLink = await invite('勉', 'manager');
  await page.reload(); await all();
  const rows = await box('入り方').locator('tr').allInnerTexts();
  assert.deepEqual(rows.map((r) => r.split(/\s+/).slice(0, 2).join(' ')), ['葵 管理者', '勉 管理者', '千代 閲覧者']);
  assert.ok(rows[0].includes('最後に入った') && rows[1].includes('招待中') && rows[2].includes('招待中'), rows.join(' | '));
});

test('the viewer gets the page for looking at values; the second manager gets the screen', { skip }, async () => {
  const cho = await person();
  await cho.goto(viewerLink);
  await press(cho, '自分のパスキーを作る');
  await cho.waitForURL(/\/view\/(#.*)?$/);
  const ben = await person();
  await ben.goto(managerLink);
  await press(ben, '自分のパスキーを作る');
  await ben.getByRole('navigation').waitFor({ timeout: 8000 }).catch(async (e) => { throw new Error(`the second manager did not get in. The page says: ${(await ben.locator('body').innerText()).slice(0, 400)} | errors: ${errors.join(' ; ')}`, { cause: e }); });
  await all(ben);
  assert.match(await box('入り方', ben).innerText(), /勉[\s\S]*管理者[\s\S]*最後に入った/);
  // A trial: a third role, added at the API only. What does an operator get when they open the console?
  const made = await page.evaluate(async () => (await fetch('api/accounts', { method: 'POST', body: JSON.stringify({ name: '大', role: 'operator' }) })).json());
  const dai = await person();
  await dai.goto(page.url().replace(/#.*$/, '') + '#invite=' + made.code);
  await press(dai, '自分のパスキーを作る');
  await dai.getByRole('navigation').waitFor({ timeout: 8000 });
  const nav = await dai.getByRole('navigation').innerText();
  assert.match(nav, /動かす/, 'an operator gets the console, with the tab for operating: ' + nav);
  await all(dai);
  assert.equal(await box('入り方', dai).count(), 0, 'and no list of people');
  await cho.context().close(); await ben.context().close(); await dai.context().close();
});

test('a new address: the page moves to it, and the old one is gone', { skip }, async () => {
  const old = page.url().replace(/#.*$/, '');
  await press(box('入り方'), '新しいアドレスを作る');
  await page.waitForURL((u) => !u.href.startsWith(old));
  await page.getByRole('navigation').waitFor();
  assert.match(page.url(), new RegExp(`^${origin}/[\\w-]{43}/#/all$`));
  assert.equal((await fetch(old)).status, 404);
  await box('入り方').getByRole('cell', { name: '葵', exact: true }).waitFor(); // still signed in: the passkey goes with the domain
  assert.deepEqual(errors, []);
});
