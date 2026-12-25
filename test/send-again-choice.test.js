import {expect, test} from 'bun:test';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

globalThis.requestAnimationFrame ??= () => 0;
globalThis.window ??= {};
globalThis.location ??= {origin: 'https://chat.test'};
const {createChatRunner} = await import('../web/src/App.jsx');
const {restoreTurns} = await import('../web/src/openui-chat.js');
const {newTurn} = await import('../web/src/events.js');

function harness() {
  let turns = [], busy = false;
  const sent = [], long = [], hist = {current: []};
  const runner = createChatRunner({
    hist, memo: {current: {text: '', n: 0, busy: false}}, ctl: {current: null}, longCtl: {current: []}, runSeq: {current: 0},
    chatIdRef: {current: 'c_1'}, readerRef: {current: {stop: () => {}}},
    getState: () => ({busy, mode: 'ask', turns, picked: [], sel: {free: true}, startLong: (i, p, rid) => long.push([i, p.task, !!rid]), roll: () => {}, aiBlock: () => ({ai: 'wolf'})}),
    setTurns: (fn) => { turns = typeof fn === 'function' ? fn(turns) : fn; },
    setBusy: (v) => { busy = v; },
    setChatId() {}, setLimit() {}, setRunAt() {}, setPanel() {}, setNavOpen() {}, setNotice() {}, setChats() {}, setFiles() {}, setValue() {},
    loadChats: () => [], saveChats() {}, vaultReady: Promise.resolve(), markEngaged: () => true, podOk: () => false, getPod: async () => false,
    runInBrowser: async () => ({status: 200}),
    runTask: async (payload, onEv) => { sent.push(payload); onEv({type: 'answer', text: 'Paris'}); return {status: 200, body: {}}; },
  });
  return {runner, sent, long, reopen: () => { const r = restoreTurns(JSON.parse(JSON.stringify(hist.current)), newTurn, () => 'u1'); hist.current = r.msgs; turns = r.turns; }};
}

const asked = 'What is the capital of France?';
for (const [name, opts, mode, task, longs] of [
  ['Quick answer', {fast: true, send: asked}, 'fast', asked, 0],
  ['Ask me first', {send: asked + '\n\nWhat I know:\n- Who is it for? my kids'}, 'chat', asked + '\n\nWhat I know:\n- Who is it for? my kids', 0],
  ['Take your time', {long: true}, 'chat', asked, 1],
]) {
  test(`${name}: Send again, also after a reload, asks the way the first send did`, async () => {
    const h = harness();
    await h.runner.run(asked, opts);
    await h.runner.run(asked, {reuse: true, at: 0});
    h.reopen();
    await h.runner.run(asked, {reuse: true, at: 0});
    expect(h.sent.map((p) => [p.mode, p.task])).toEqual(Array(3).fill([mode, task]));
    expect(h.long).toEqual(Array(3 * longs).fill([0, asked, true]));
  });
}

const executablePath = process.env.CHROMIUM_PATH || chromium.executablePath();
const asset = (name) => fileURLToPath(new URL('../web/dist/' + name, import.meta.url));
test.skipIf(!existsSync(executablePath) || !existsSync(asset('app.js')))('a double click on the gear opens Settings and leaves it open, a later click outside closes it', async () => {
  const browser = await chromium.launch({executablePath});
  try {
    const page = await browser.newPage({viewport: {width: 1280, height: 800}});
    await page.route('**/*', (route) => {
      const path = new URL(route.request().url()).pathname;
      if (['/', '/app.js', '/app.css'].includes(path)) return route.fulfill({path: asset(path === '/' ? 'index.html' : path.slice(1))});
      return route.fulfill({json: {}});
    });
    await page.goto('http://localhost/');
    const gear = page.locator('[data-settings]');
    await gear.waitFor();
    const b = await gear.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
    const open = () => page.locator('dialog:modal').count();
    await page.mouse.click(x, y);
    await page.locator('dialog:modal').waitFor();
    await page.mouse.down({clickCount: 2}); await page.mouse.up({clickCount: 2});
    await page.waitForTimeout(500);
    expect(await open()).toBe(1);
    await page.mouse.click(x, y);
    await page.waitForTimeout(500);
    expect(await open()).toBe(0);
  } finally { await browser.close(); }
}, 30000);
