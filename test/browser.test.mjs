// The screen in a real browser (the Chrome on this machine, without a window), with a passkey made by the browser's
// own stand-in authenticator. This is the only test that runs the script of the screen. Skipped when there is no Chrome.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';
import { CODE, DOOR, install, stopAll, until } from './local.mjs';

const CHROME = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
const skip = CHROME ? false : 'no Chrome on this machine';
const PORT = 8851, HEAD = process.env.HUBSHIP_HEAD ? `/${process.env.HUBSHIP_HEAD}` : '', root = `http://localhost:${PORT}${HEAD}`, base = `${root}/${DOOR}/`; // HEAD: a trial, every path under one word (local.mjs)
let browser, page, errors = [], asked = [], yes = true; // asked: what the page asked in a window of its own; yes: the answer

/** A page in a browser of its own, with an authenticator. */
async function person(options = {}) {
  const context = await browser.newContext({ locale: 'ja-JP', timezoneId: 'Asia/Tokyo', ...options }), p = await context.newPage();
  p.setDefaultTimeout(30_000);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  p.on('dialog', (d) => { asked.push(d.message()); return yes ? d.accept() : d.dismiss(); });
  const cdp = await context.newCDPSession(p);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  return p;
}
before(async () => {
  if (skip) return;
  await install(PORT);
  browser = await chromium.launch({ executablePath: CHROME, headless: true });
  page = await person();
});
after(async () => { await browser?.close(); stopAll(); });

/** Goes to a tab, and waits until it is there: the page before it stays until then. */
const tab = async (name, p = page) => { const link = p.getByRole('navigation').getByRole('link', { name, exact: true }); await link.click(); await link.and(p.locator('.here')).waitFor(); };
const box = (title, p = page) => p.locator('section').filter({ has: p.getByRole('heading', { name: title, exact: true }) });
const press = (where, name) => where.getByRole('button', { name, exact: true }).click();
const fill = (where, label, value) => where.getByLabel(label, { exact: true }).fill(value);
const choose = (where, label, option) => where.getByRole('combobox', { name: label, exact: true }).selectOption(option);
const post = async (key, body) => (await fetch(`${root}/${key}`, { method: 'POST', body: JSON.stringify(body) })).json();
/** Each goes on from the one before: when one fails, the rest would only wait in vain. */
let failed = false;
const step = (name, run) => test(name, { skip }, async (t) => { if (failed) return t.skip('an earlier one failed'); try { await run(); } catch (e) { failed = true; await page?.screenshot({ path: process.env.SHOT }).catch(() => {}); throw e; } });
const nothingWrong = () => assert.deepEqual(errors, [], 'no script error, and nothing refused by the Content-Security-Policy');
/** Adds a device on its tab and returns the key that is shown. */
async function added(name, tags = '') {
  await tab('デバイス');
  await fill(box('デバイスを足す'), '名前', name); await fill(box('デバイスを足す'), 'タグ（カンマで区切る）', tags);
  await press(box('デバイスを足す'), 'デバイスを足す');
  await box('デバイス').getByRole('link', { name }).waitFor();
  const key = new RegExp(`^ws://localhost:\\d+${HEAD}/([\\w.-]+)$`).exec(await page.locator('.once pre').first().innerText())?.[1];
  assert.ok(key); return key;
}

step('the first passkey is made in the browser, and the owner is in', async () => {
  await page.goto(`${base.slice(0, -1)}#setup=${CODE}`); // also without the last slash
  await page.getByRole('button', { name: '最初のパスキーを作る' }).click();
  await page.getByRole('heading', { name: 'はじめに' }).waitFor();
  assert.ok(!page.url().includes('setup='), 'the code is gone from the address bar');
  assert.equal((await page.context().cookies()).find((c) => c.name === '__Host-s')?.httpOnly, true);
  await tab('全体の設定'); await press(box('パスキー'), 'ログアウト');
  await page.getByRole('button', { name: 'パスキーで入る' }).click();
  await page.getByRole('navigation').waitFor();
});

let thermo, fan;
step('a device is added, its key shown once, and what it sends appears by itself', async () => {
  thermo = await added('台所の温度計', '家'); fan = await added('台所の扇', '家, 動く');
  await page.reload(); await box('デバイス').getByRole('link', { name: '台所の扇' }).waitFor();
  assert.equal(await page.locator('.once').count(), 0, 'the key is not shown a second time');
  for (const temp of [20, 21.5]) await post(thermo, { state: { fw: '1' }, now: { temp } });
  await page.getByText('fw: 1').waitFor(); // nobody asked for the page anew: it heard
  await tab('値'); await page.getByRole('link', { name: '台所の温度計' }).click();
  await page.locator('svg.graph path.line').waitFor({ state: 'attached' }); // two values in one second: a line with no width
  await post(thermo, { now: { temp: 23 } });
  await page.locator('.figureNow').getByText('23', { exact: true }).waitFor();
  await page.locator('svg.graph').hover(); await page.locator('.tip').waitFor();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'エクスポート（CSV）' }).click()]);
  assert.equal(download.suggestedFilename(), 'values.csv');
});

step('one device, a group and all are told in the same way; whether they are so is seen as it happens', async () => {
  await tab('動かす');
  const lasting = box('目標の状態');
  await fill(lasting, '何を', 'fan'); await fill(lasting, '値', 'on'); await press(lasting, '設定する');
  await page.getByText('うまくいきませんでした: 埋めてください: 対象').waitFor(); // nobody is chosen yet: nothing moves
  assert.equal(await lasting.getByLabel('何を', { exact: true }).inputValue(), 'fan', 'what was typed stays');
  await choose(page, '対象', 'group'); await press(box('動かす'), '動く');
  await box('動かす').getByText('1 台').waitFor();
  await press(lasting, '設定する');
  await page.getByText('できました。 1 台').waitFor();
  await page.getByText('同期済みのデバイス: 1 / 2').waitFor();
  const once = box('コマンドを送る');
  await choose(page, '対象', 'device'); await choose(page, 'デバイス', { label: '台所の扇' });
  await fill(once, 'コマンドの名前', 'beep'); await fill(once, '引数（JSON）', '{"times": 2}'); await press(once, '送る');
  await once.getByText('beep {"times":2}').waitFor();
  const got = await post(fan, {});
  assert.deepEqual([got.desired, got.commands.map((c) => [c.name, c.args])], [{ fan: 'on' }, [['beep', { times: 2 }]]]);
  await post(fan, { state: { fan: 'on' }, done: [{ id: got.commands[0].id }] });
  await page.getByText('同期済みのデバイス: 2 / 2').waitFor();
  await tab('見わたす'); await press(box('すぐ切り替える'), '切り替える: off');
  await box('すぐ切り替える').getByText('fan: off').waitFor();
  assert.deepEqual((await post(fan, {})).desired, { fan: 'off' });
});

step('what is chosen or typed stays, when someone new speaks up while the network is slow', async () => {
  await tab('動かす');
  const ns = await page.evaluate(async () => (await (await fetch('api/state')).json()).namespaces[0].id), whom = page.getByRole('combobox', { name: '対象', exact: true }), what = box('目標の状態').getByLabel('何を', { exact: true });
  const ask = (path, body) => page.evaluate(async ([p, b]) => (await fetch(p, { method: 'POST', body: JSON.stringify(b) })).json(), [`api/namespaces/${ns}/devices${path}`, body]);
  for (const [field, put, value] of [[whom, () => whom.selectOption('device'), 'device'], [what, () => what.fill('led'), 'led']]) {
    let begun; const drawing = new Promise((r, no) => { begun = r; setTimeout(() => no(new Error('the page was not drawn anew')), 10_000).unref(); });
    await page.route('**/api/state', async (route) => { begun(); await new Promise((r) => setTimeout(r, 1000)); await route.continue(); });
    const made = await ask('', { name: '新入り', tags: [] }); await post(made.key, { state: { fw: '1' } });
    await drawing; await put(); await page.waitForTimeout(2000); // the page is fetched anew, unasked, and nobody waits for it
    assert.equal(await field.inputValue(), value);
    await page.unroute('**/api/state'); await ask(`/${made.id}/remove`, {}); await page.reload(); await what.waitFor(); // as it was before
  }
});

step('a Workflow is made from each common shape, without writing JSON', async () => {
  await tab('オートメーション');
  const make = box('よくある形から作る'), draft = page.locator('details textarea');
  const shapes = {
    'デバイスがオフラインになったら、通知する': [{}, { when: { of: 'all', silent: true } }],
    '値がしきい値を越えたら、通知する': [{ フィールド: 'temp', しきい値: '30.5', '何分続いたら': '2' }, { when: { of: 'all', point: 'temp', above: 30.5, for: '2m', calm: '5m' } }],
    'そのままの時間が長すぎたら、通知する': [{ 報告された状態の項目: 'door', 'どうなったら': 'open' }, { when: { of: 'all', state: 'door', is: 'open', for: '10m' } }],
    '値がしきい値を越えているあいだ、動かす': [{ フィールド: 'temp', しきい値: '28', 何を: 'fan', 'どうする': 'on', '終わったら': 'off', 変える対象: 'all' }, { steps: [{ desired: { to: 'all', set: { fan: 'on' } } }], after: [{ desired: { to: 'all', set: { fan: 'off' } } }] }],
    '何か起きたら、ほかのデバイスを変える': [{ 'イベントの名前': 'press', 何を: 'led', 'どうする': 'true', 変える対象: 'all' }, { when: { of: 'all', event: 'press' }, steps: [{ desired: { to: 'all', set: { led: true } } }] }],
    '決まった時刻に、目標の状態を変える': [{ 時刻: '07:30', 何を: 'led', 'どうする': 'on', 変える対象: 'all' }, { when: { at: '07:30' } }],
    '決まった時刻に、コマンドを送る': [{ 時刻: '22:00', コマンドの名前: 'close', 変える対象: 'all' }, { steps: [{ command: { to: 'all', name: 'close' } }] }],
    'Webhook が呼ばれたら、通知する': [{ 通知の文: '{{data.what}}' }, { when: { hook: true }, steps: [{ notify: { text: '{{data.what}}' } }] }],
    'スマホが着いた・出たら、目標の状態を変える': [{ 場所の名前: '家', 何を: 'led', 'どうする': 'on', 変える対象: 'all' }, { when: { hook: 'automation', place: '家', event: 'arrived' } }],
  };
  await choose(make, '形', { label: '値がしきい値を越えたら、通知する' });
  await press(make, '作る'); await page.getByText('埋めてください: フィールド').waitFor(); // a blank left empty is said, and nothing is made
  for (const [shape, [blanks, is]] of Object.entries(shapes)) {
    await choose(make, '形', { label: shape });
    for (const [label, value] of Object.entries(blanks)) { if (label === '変える対象') await choose(make, label, value); else await fill(make, label, value); }
    await press(make, 'JSON で見る');
    await page.waitForFunction((n) => document.querySelector('details textarea').value.includes(n), shape);
    const made = JSON.parse(await draft.inputValue());
    for (const [k, v] of Object.entries(is)) assert.deepEqual(made[k], v, shape);
    await press(make, '作る');
    await page.getByRole('heading', { name: new RegExp(shape) }).waitFor();
    await tab('オートメーション'); await box('オートメーション').getByRole('link', { name: shape }).waitFor();
  }
});

step('one is tried on what already happened, then kept; it runs, tells, and its trace can be read', async () => {
  await tab('オートメーション');
  const make = box('よくある形から作る');
  await make.getByText('設定を書く（JSON）').click();
  await page.locator('details textarea').fill(JSON.stringify({ name: '暑い', when: { of: ['家'], point: 'temp', above: 22 }, steps: [{ notify: { text: '台所が暑い' } }] }));
  await press(make, '保存');
  await page.getByRole('heading', { name: '暑い' }).waitFor();
  await press(page.locator('main'), '過去データでのテスト');
  await page.getByText('この7日なら、1 回、トリガーになっていました。').waitFor();
  await post(thermo, { now: { temp: 31 } });
  await tab('見わたす'); await box('通知').getByText('台所が暑い').waitFor();
  await tab('オートメーション'); await box('オートメーション').getByRole('link', { name: '暑い', exact: true }).click();
  await page.getByText('通知した', { exact: true }).waitFor();
  await tab('イベント'); await box('イベント').getByText('はじめて通信した').first().waitFor();
});

step('a Board is drawn, and drawn again when a value changes', async () => {
  await tab('見せる');
  const add = box('値を、デバイスの画面に出す');
  await fill(add, '名前', '温度'); await fill(add, 'フィールド', 'temp'); await press(add, '出す');
  await page.getByText('埋めてください: 出す対象').waitFor();
  await choose(add, '出す対象', 'all'); await press(add, '出す');
  await box('温度').getByText('31', { exact: true }).waitFor();
  await post(thermo, { now: { temp: 27.5 } });
  await box('温度').getByText('27.5', { exact: true }).waitFor();
});

step('a file is put here and given to all; who has it is seen by its name', async () => {
  await tab('動かす'); const files = box('ファイル');
  await files.locator('input[type=file]').setInputFiles({ name: '冬の絵.png', mimeType: 'image/png', buffer: Buffer.from('a picture') });
  await files.getByRole('link', { name: '冬の絵.png' }).waitFor(); assert.equal(await files.getByLabel('何として').inputValue(), 'image');
  await press(files, '配る'); await page.getByText('埋めてください: 対象').waitFor();
  await choose(page, '対象', 'all'); await press(files, '配る'); await page.getByText('できました。 2 台').waitFor();
  const { image } = (await post(fan, {})).desired; assert.equal(await (await fetch(`${root}/${fan}/${image}`)).text(), 'a picture');
  await post(fan, { state: { image } }); await choose(page, '対象', 'all'); await page.getByText('image: \u2014 \u2192 冬の絵.png').waitFor();
  assert.equal(await files.getByRole('button', { name: '消す' }).count(), 0, 'it stays as long as somebody should have it');
  const [down] = await Promise.all([page.waitForEvent('download'), files.getByRole('link', { name: '冬の絵.png' }).click()]); assert.equal(down.suggestedFilename(), '冬の絵.png');
  await box('設定してあること').getByRole('row', { name: /image: 冬の絵.png/ }).getByRole('button', { name: '取り消す' }).click();
  await press(files, '消す'); await files.getByRole('link', { name: '冬の絵.png' }).waitFor({ state: 'detached' });
  await post(fan, { state: { image: null } });
  // A program goes out little by little, unless somebody wants it otherwise.
  await files.locator('input[type=file]').setInputFiles({ name: 'v2.bin', mimeType: 'application/octet-stream', buffer: Buffer.from('a program') });
  await files.getByRole('link', { name: 'v2.bin' }).waitFor(); assert.deepEqual([await files.getByLabel('何として').inputValue(), await files.getByLabel('段階的ロールアウト').isChecked()], ['program', true]);
  await choose(page, '対象', 'all'); await press(files, '配る'); const going = files.getByRole('row', { name: /program: v2.bin/ }); await going.getByText('0 / 2').waitFor();
  const [one, other] = (await Promise.all([fan, thermo].map(async (k) => [k, (await post(k, {})).desired.program]))).sort((a, b) => (b[1] ?? '').localeCompare(a[1] ?? '')); assert.ok(one[1] && !other[1], 'one of the two');
  await post(one[0], { state: { program: one[1] } }); await going.getByText('1 / 2').waitFor(); await going.getByText(/次は/).waitFor();
  await going.getByRole('button', { name: '取り消す' }).click(); await going.waitFor({ state: 'detached' }); assert.equal((await post(one[0], { state: { program: null } })).desired.program, undefined);
  await press(files, '消す'); await files.getByRole('link', { name: 'v2.bin' }).waitFor({ state: 'detached' });
});

step('what is marked "only by hand": a person is asked once more, and it is done only after a yes', async () => {
  await tab('動かす');
  const marks = box('手動のみ');
  await marks.getByText('印を付ける').click(); await choose(marks, '対象', 'device'); await choose(marks, 'デバイス', { label: '台所の扇' });
  await fill(marks, 'コマンドの名前か、目標の状態の項目', 'fan'); await press(marks, '足す');
  await marks.getByRole('cell', { name: 'fan' }).waitFor();
  asked = []; yes = false;
  const lasting = box('目標の状態'), say = async () => { await choose(page, '対象', 'all'); await fill(lasting, '何を', 'fan'); await fill(lasting, '値', 'low'); await press(lasting, '設定する'); };
  const was = (await post(fan, {})).desired.fan;
  await say(); await page.waitForTimeout(500); assert.deepEqual([asked.length, (await post(fan, {})).desired.fan], [1, was], 'they thought better of it');
  yes = true; await press(lasting, '設定する'); await page.getByText('できました。 2 台').waitFor();
  assert.deepEqual((await post(fan, {})).desired, { fan: 'low' }); assert.match(asked[0], /「手動のみ」の印が付いています: fan → すべて/); assert.equal(asked.length, 2);
  await tab('デバイス'); await box('デバイス').getByRole('link', { name: '台所の扇' }).click(); await box('報告された状態').getByText('手動のみ').waitFor();
});

step('a trial: a Workflow asks; the question is on the page as it comes, and a yes there lets it go on', async () => {
  await tab('オートメーション'); const make = box('よくある形から作る'); await make.getByText('設定を書く（JSON）').click();
  await page.locator('details textarea').fill(JSON.stringify({ name: '寒い', when: { of: ['家'], point: 'temp', below: 5 }, steps: [{ ask: { text: '{{value}} 度。暖房を入れますか', limit: '30m', as: 'heat' } }, { check: { answer: 'heat', is: true } }, { notify: { text: '暖房を入れた' } }] }));
  await press(make, '保存'); await page.getByRole('heading', { name: '寒い' }).waitFor();
  await tab('見わたす'); await post(thermo, { now: { temp: 2 } });
  const q = box('オートメーションが、聞いています'); await q.getByText('2 度。暖房を入れますか').first().waitFor(); await press(q, 'はい');
  await box('通知').getByText('暖房を入れた').waitFor(); await page.getByRole('heading', { name: 'オートメーションが、聞いています' }).waitFor({ state: 'detached' });
});

step('a trial: asked first, summed up, only to some phones, and later: made from blanks, without writing JSON', async () => {
  await tab('オートメーション'); const make = box('よくある形から作る');
  const shape = async (name, blanks) => {
    await choose(make, '形', { label: name });
    for (const [label, value] of blanks) { const c = make.getByRole('combobox', { name: label, exact: true }); if (await c.count() && await c.evaluate((e) => e.tagName === 'SELECT')) await choose(make, label, value); else await fill(make, label, value); }
    await press(make, 'JSON で見る'); await page.waitForFunction((n) => document.querySelector('details textarea').value.includes(n), name); return JSON.parse(await page.locator('details textarea').inputValue());
  };
  const asks = await shape('値がしきい値を越えたら、人に聞いてから、変える', [['フィールド', 'temp'], ['しきい値を', 'below'], ['しきい値', '5'], ['答えを待つ時間（分）', '20'], ['だれの電話へ', 'owner'], ['変える対象', 'all'], ['何を', 'heat'], ['どうする', 'on']]);
  assert.deepEqual(asks.steps.map((x) => Object.keys(x)[0]), ['ask', 'check', 'desired']); assert.deepEqual(asks.steps[0].ask, { text: '{{device}}: {{value}}。動かしますか', limit: '20m', as: 'ok', to: ['owner'] });
  await press(make, '作る'); await page.getByRole('heading', { name: '値がしきい値を越えたら、人に聞いてから、変える' }).waitFor();
  await tab('オートメーション'); const sum = await shape('決まった時刻に、1日のまとめを通知する', [['時刻', '20:00'], ['フィールド', 'temp'], ['この24時間の', 'max'], ['計算（n が、その数）', 'round(n * 1.8 + 32)']]);
  assert.deepEqual(sum.steps, [{ read: { of: 'all', point: 'temp', over: '1d', how: 'max', as: 'n' } }, { calc: { as: 'r', is: 'round(answer.n * 1.8 + 32)' } }, { notify: { text: '{{answer.r}}' } }]);
  await press(make, '作る'); await page.getByRole('heading', { name: '決まった時刻に、1日のまとめを通知する' }).waitFor();
  await tab('オートメーション'); const late = await shape('デバイスがオフラインになったら、通知する', [['すぐでなく、この時刻に（なくてもよい）', '07:00']]); assert.equal(late.steps[0].notify.later, '07:00'); assert.equal(late.steps[0].notify.to, undefined);
  await press(make, '作る'); await page.getByRole('heading', { name: 'デバイスがオフラインになったら、通知する' }).waitFor(); nothingWrong();
});

step('a trial: the notice on the phone says yes or no by itself; where that fails, the page opens', async () => {
  // The push arrives through the browser's own tools, and the button is pressed by the script of the background: no push service, no hand.
  const ns = new URL(page.url()).hash.split('/')[1] || 'main', api = (path, body) => page.evaluate(async ([p, b]) => (await fetch('api/' + p, b ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) } : {})).json(), [path, body]);
  await page.context().grantPermissions(['notifications'], { origin: new URL(root).origin });
  const [worker] = await Promise.all([page.context().serviceWorkers()[0] ?? page.context().waitForEvent('serviceworker'), page.evaluate(async () => { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; })]);
  const { id } = await api(`namespaces/${ns}/flows`, { name: '門', when: { hand: true }, steps: [{ ask: { text: '門を閉めますか', limit: '30m', as: 'shut' } }, { check: { answer: 'shut', is: true } }, { notify: { text: '閉めた' } }] });
  const ask = async () => { await api(`namespaces/${ns}/flows/${id}/start`, {}); let q; assert.ok(await until(async () => (q = (await api(`namespaces/${ns}/flows/asked`)).asked.find((x) => x.flow === id)), 10)); return q; };
  const arrives = (q) => worker.evaluate(async (m) => { const e = new PushEvent('push', { data: JSON.stringify(m) }), waits = []; e.waitUntil = (p) => waits.push(p); self.dispatchEvent(e); await Promise.all(waits); return (await self.registration.getNotifications()).map((n) => [n.body, n.actions.map((a) => a.title)]); }, { title: '門', body: q.text, ns, asks: `${id} ${q.run}` });
  const says = (action) => worker.evaluate(async (what) => { const [notification] = await self.registration.getNotifications(), e = new NotificationEvent('notificationclick', { notification, action: what }), waits = []; let opened = null; Object.defineProperty(self.clients, 'openWindow', { configurable: true, value: async (u) => { opened = u; } }); e.waitUntil = (p) => waits.push(p); self.dispatchEvent(e); await Promise.all(waits); return opened; }, action);
  await tab('オートメーション'); await tab('見わたす'); await box('手動で始める').getByRole('button', { name: '門', exact: true }).waitFor(); // started from the first page, too
  const trace = async () => (await api(`namespaces/${ns}/flows/${id}`)).runs[0];
  let q = await ask(); assert.deepEqual(await arrives(q), [['門を閉めますか', ['はい', 'いいえ']]]);
  assert.equal(await says('yes'), null, 'nothing opens: it is said'); assert.ok(await until(async () => (await trace()).status === 'complete', 10), JSON.stringify(await trace()));
  q = await ask(); await arrives(q); assert.equal(await says('no'), null); assert.ok(await until(async () => (await trace()).status === 'stopped', 10));
  await arrives(q); assert.match(await says('yes'), new RegExp(`#/${ns}$`), 'too late: the page tells how it stands'); 
  q = await ask(); await arrives(q); assert.match(await says(''), new RegExp(`#/${ns}$`), 'pressed beside the buttons: the page'); await api(`namespaces/${ns}/flows/${id}/remove`, {});
});

step('a trial: a value is written down by hand, a sensor is put right, a picture is looked at', async () => {
  await tab('値'); await box('値').getByRole('link', { name: '台所の温度計' }).click(); await page.getByRole('heading', { name: '台所の温度計' }).waitFor();
  const open = async (title) => { const d = page.locator('details').filter({ hasText: title }); if (!(await d.first().evaluate((e) => e.open))) await d.first().getByText(title, { exact: true }).click(); return d.first(); };
  const hand = await open('値を、手で書き残す'); await fill(hand, '値', '18.5'); await fill(hand, 'ひとこと（なくてもよい）', '水銀の温度計で'); await press(hand, '書き残す'); await page.getByText('できました。').waitFor();
  await page.getByText('表で見る').first().click(); await page.getByRole('row').filter({ hasText: '18.5' }).filter({ hasText: '人が書いた' }).first().waitFor({ state: 'attached' });
  const right = await open('ずれていたセンサーの値を、直す'); await fill(right, 'いつから', '2026-01-01T00:00'); await fill(right, '足す数', '1'); await press(right, '直す'); await page.locator('table').getByText('19.5').first().waitFor({ state: 'attached' }); await open('表で見る'); await page.getByRole('row').filter({ hasText: '19.5' }).filter({ hasText: '人が書いた' }).first().waitFor({ state: 'attached' });
  await page.evaluate(async () => { // as it was, for what follows
    const [, ns, , set] = location.hash.split('/'), at = `api/namespaces/${ns}/datasets/${set}`, say = (what, b) => fetch(`${at}/${what}`, { method: 'POST', body: JSON.stringify(b) }), now = Math.floor(Date.now() / 1000), { points } = await (await fetch(`${at}/points?name=temp`)).json();
    await say('adjust', { name: 'temp', from: now - 86400, to: now, add: -1 }); for (const [t, , src] of points) if (src === 'hand') await say('forget', { name: 'temp', from: t, to: t });
  });
  await tab('イベント'); await page.getByText('値を書き残した').first().waitFor(); await page.getByText('値のずれを直した').first().waitFor(); await page.getByText('水銀の温度計で').first().waitFor();
  const ns = new URL(page.url()).hash.split('/')[1] || 'main'; await page.evaluate(async (n) => { const c = new OffscreenCanvas(8, 8); c.getContext('2d').fillRect(0, 0, 8, 8); await fetch(`api/namespaces/${n}/files?name=door.png`, { method: 'POST', body: await c.convertToBlob() }); await fetch(`api/namespaces/${n}/files?name=notes.txt`, { method: 'POST', body: 'words' }); }, ns);
  await tab('動かす'); const seen = page.getByRole('row').filter({ hasText: 'door.png' }); await press(seen, '見る'); await page.waitForFunction(() => document.querySelector('img.seen')?.naturalWidth === 8);
  await press(page.getByRole('row').filter({ hasText: 'notes.txt' }), '見る'); await page.getByText('ブラウザーで見られる絵では、ありません。').waitFor(); nothingWrong();
});

step('values of two devices are laid over each other; one is laid over the time before', async () => {
  await post(fan, { now: { temp: 24 } });
  await tab('値'); await page.getByText('重ねて比べる').click();
  const over = page.locator('details[open]'); await press(over, '台所の温度計'); await press(over, '比べる'); await page.getByText('2つ以上、選んでください').waitFor();
  await press(over, '台所の扇'); await press(over, '比べる');
  await page.getByRole('heading', { name: 'temp' }).waitFor();
  assert.deepEqual((await page.locator('.legend').innerText()).split(/\s*\n\s*/).sort(), ['台所の扇', '台所の温度計']); assert.equal(await page.locator('svg.graph path.line').count(), 2);
  await post(fan, { now: { temp: 19 } }); await box('いまの値').getByText('19', { exact: true }).waitFor();
  await page.getByRole('link', { name: '1か月' }).click(); await page.locator('svg.graph').waitFor({ state: 'attached' });
  await tab('値'); await page.getByText('重ねて比べる').waitFor(); await box('値').getByRole('link', { name: '台所の温度計' }).click();
  await page.getByRole('heading', { name: '台所の温度計' }).waitFor(); await page.getByRole('link', { name: '1か月' }).click(); await page.getByRole('link', { name: '1年前と重ねる' }).click();
  await page.getByText('そのころの値は、ありません。').waitFor(); await page.locator('svg.graph').waitFor({ state: 'attached' });
});

step('settings of the place and of everything: a clock, a key for a program, a host, a Secret, the way out', async () => {
  await tab('このワークスペース');
  await fill(box('設定'), 'タイムゾーン', 'Mars/Base'); await press(box('設定'), '保存');
  await page.getByText('タイムゾーンは Asia/Tokyo のように書きます').waitFor();
  await fill(box('設定'), 'タイムゾーン', 'Asia/Tokyo'); await press(box('設定'), '保存'); await page.getByText('できました。').waitFor();
  await fill(box('API キー'), '名前', '壁の画面'); await press(box('API キー'), '足す');
  const address = await page.locator('.once pre').innerText();
  assert.equal((await (await fetch(address)).json()).devices.length, 2);
  await tab('全体の設定');
  const outside = box('ほかのサービス');
  await fill(outside, 'ホスト（api.example.com）', 'api.example.com'); await press(outside, '許可する'); await outside.getByRole('cell', { name: 'api.example.com' }).waitFor();
  await fill(outside, 'シークレットの名前', 'plug_token'); await fill(outside, 'シークレットの値', 'tok-98765'); await press(outside, '保存'); await outside.getByRole('cell', { name: 'plug_token' }).waitFor();
  assert.ok(!(await page.content()).includes('tok-98765'));
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: '全部をエクスポート' }).click()]);
  assert.match(download.suggestedFilename(), /^export-\d{4}-\d\d-\d\d\.ndjson$/);
  errors = errors.filter((e) => !/status of 400/.test(e)); // that was the clock on Mars
  nothingWrong();
});

step('a trial: what had only an API has a field: where the place lies, how a value is shown, a Workflow as it was before', async () => {
  const settled = () => page.locator('#said').getByText(/./).first().waitFor();
  await tab('このワークスペース'); await fill(box('設定'), '緯度（北が＋）', '35.68'); await fill(box('設定'), '経度（東が＋）', '139.77'); await press(box('設定'), '位置を保存'); await settled();
  assert.deepEqual([await box('設定').getByLabel('緯度（北が＋）', { exact: true }).inputValue(), await box('設定').getByLabel('経度（東が＋）', { exact: true }).inputValue()], ['35.68', '139.77']);
  await tab('値'); await page.locator('main').getByRole('link', { name: '台所の温度計', exact: true }).first().click();
  const shown = box('画面での見せ方'); await fill(shown, '表示する名前', '温度'); await fill(shown, '単位', '℃'); await press(shown, '保存'); await settled();
  await tab('値'); await page.locator('.chip').filter({ hasText: '温度' }).filter({ hasText: '℃' }).first().waitFor();
  await tab('オートメーション'); await box('オートメーション').getByRole('link', { name: '暑い', exact: true }).click(); await page.getByRole('heading', { name: '暑い' }).waitFor();
  const json = page.locator('main textarea'), was = await json.inputValue(); assert.equal(await page.getByRole('button', { name: '1つ前の形に戻す' }).count(), 0, 'nothing before it yet');
  await json.fill(was.replace('台所が暑い', '台所がとても暑い')); await press(page.locator('main'), '保存'); await settled();
  assert.match(await page.locator('main textarea').inputValue(), /とても/); await press(page.locator('main'), '1つ前の形に戻す'); await settled();
  assert.ok(!(await page.locator('main textarea').inputValue()).includes('とても'), 'as it was');
  await tab('このワークスペース'); const moments = box('戻せる時点'); await fill(moments, '何をする前か', '配線を変える'); await press(moments, 'いまを控える'); await settled(); await moments.getByRole('cell', { name: '配線を変える' }).waitFor(); assert.equal(await moments.getByRole('row').filter({ hasText: '配線を変える' }).getByRole('button', { name: 'ここへ戻す' }).count(), 1); // going back itself: only on an account (check 33)
  // One wrong value is taken away, on the page of the value.
  await post(thermo, { now: { temp: 999 } }); await tab('値'); await page.locator('main').getByRole('link', { name: '台所の温度計', exact: true }).first().click(); await page.getByText('表で見る').click();
  const wild = page.getByRole('row').filter({ hasText: '999' }); await wild.first().waitFor(); await press(wild.first(), '消す'); await settled(); assert.equal(await page.getByRole('row').filter({ hasText: '999' }).count(), 0);
  await tab('このワークスペース'); await box('戻せる時点').getByRole('cell', { name: '値を消す直前' }).first().waitFor();
});

step('someone is let into one place: they see only that, and only what they may do; and are out at once', async () => {
  await tab('全体の設定');
  await fill(box('ワークスペース'), '名前', '離れ'); await choose(box('ワークスペース'), '置く地域', 'apac'); await press(box('ワークスペース'), 'ワークスペースを足す');
  await page.getByRole('combobox', { name: 'ワークスペース' }).getByText('離れ').waitFor({ state: 'attached' });
  const light = await added('離れの灯り'); await post(light, { state: { light: 'off' }, now: { temp: 12 } });
  await tab('全体の設定');
  // A trial: one value, place by place.
  const side = box('1つの値を、ワークスペースごとに並べる'); await fill(side, 'フィールド', 'temp'); await press(side, '並べる');
  await side.getByRole('row', { name: /離れ/ }).getByRole('cell', { name: '12', exact: true }).first().waitFor(); await side.getByRole('row', { name: /Main/ }).getByRole('cell').nth(5).waitFor();
  const people = box('招待した人');
  await people.getByText('招待する', { exact: true }).first().click();
  const form = people.locator('details'); await fill(form, '名前', 'カイ'); await choose(form, 'Main', ''); await choose(form, '離れ', 'use'); await press(form, '招待する');
  await people.getByText('招待中（まだ入っていない）').waitFor();
  const link = await page.locator('.once pre').innerText(); assert.match(link, /#invite=[\w-]{40,}$/);
  // A trial: let in until a day.
  await fill(people, 'いつまで入れるか', '2031-01-01'); await press(people, '保存'); await page.locator('#said').getByText(/./).first().waitFor(); assert.equal(await box('招待した人').getByLabel('いつまで入れるか', { exact: true }).inputValue(), '2031-01-01');

  const kai = await person({ viewport: { width: 390, height: 800 } });
  await kai.goto(link); await kai.getByRole('button', { name: '自分のパスキーを作る' }).click();
  await kai.getByRole('navigation').waitFor();
  assert.deepEqual(await kai.getByRole('navigation').getByRole('link').allInnerTexts(), ['見わたす', 'デバイス', '値', '動かす', 'オートメーション', '見せる', 'イベント', '全体の設定'], 'no settings of the place');
  assert.equal(await kai.getByRole('combobox').count(), 0, 'and no word of another place');
  await kai.getByText('カイ · 見る・操作する').waitFor(); // how far they may go here stands next to their name
  await tab('デバイス', kai); await box('デバイス', kai).getByRole('link', { name: '離れの灯り' }).waitFor();
  assert.equal(await kai.getByText('台所の温度計').count(), 0); assert.equal(await box('デバイスを足す', kai).count(), 0);
  await tab('動かす', kai); await choose(kai, '対象', 'all');
  await fill(box('目標の状態', kai), '何を', 'light'); await fill(box('目標の状態', kai), '値', 'on'); await press(box('目標の状態', kai), '設定する');
  await box('設定してあること', kai).getByText('light: on').waitFor();
  assert.deepEqual((await post(light, {})).desired, { light: 'on' });
  assert.ok(await kai.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing is wider than the phone');
  await tab('全体の設定', kai); await box('パスキー', kai).waitFor();
  for (const title of ['更新', 'データ', '招待した人', 'ほかのサービス']) assert.equal(await box(title, kai).count(), 0, title);
  await choose(page, 'カイ · 離れ', 'see'); await page.getByText('できました。').waitFor();
  await kai.reload(); await kai.getByRole('navigation').waitFor(); await tab('動かす', kai); await box('設定してあること', kai).waitFor();
  assert.equal(await box('目標の状態', kai).count(), 0, 'who may only look is not offered more');
  await kai.getByText('カイ · 見る', { exact: true }).waitFor();
  await choose(people, 'カイ · 離れ', '');
  await kai.getByText('まだ、入れるワークスペースがありません。').waitFor(); // told by the place: nothing was pressed here
  await kai.context().close();
  nothingWrong();
});
