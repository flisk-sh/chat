// The language menu in the real page: every row can be reached on a low screen, "English" is always called English, and a change of
// language keeps the open chat, the typed text and the files.
import {expect, test} from 'bun:test';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright';
import {handle} from '../src/index.js';
import {newAnonLogin} from '../src/session.js';
import {LANG_PAGES, keepForLang, takeFromLang} from '../web/src/lang-pill.js';
import {makeSession} from './sessions.js';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const skip = !existsSync(executablePath);
const ORIGIN = 'https://chat.test';

async function open(browser, path, viewport) {
  const env = {PUBLIC_ORIGIN: ORIGIN, SESSION_SECRET: 's'};
  const cookie = (await makeSession(env, newAnonLogin())).split(';')[0];
  const page = await browser.newPage({viewport, locale: 'en-US'});
  page.setDefaultTimeout(8000);
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== ORIGIN) return route.abort();
    if (url.pathname === '/api/run') return route.fulfill({contentType: 'application/x-ndjson', body: '{"type":"answer","text":"Paris is the capital."}\n{"type":"done"}\n'});
    if (url.pathname.startsWith('/api/')) return route.fulfill({json: {}});
    const res = await handle(new Request(url, {headers: {cookie}}), env, {fetchImpl: async () => Response.json({})});
    return route.fulfill({status: res.status, headers: Object.fromEntries([...res.headers].filter(([k]) => k !== 'content-security-policy')), body: Buffer.from(await res.arrayBuffer())});
  });
  await page.goto(ORIGIN + path);
  await page.locator('.chat-lang>summary').waitFor();
  return page;
}

async function choose(page, code) {
  await page.locator('.chat-lang>summary').click();
  await page.locator(`.chat-lang a[hreflang=${code}]`).click();
  await page.waitForURL((u) => u.pathname === (code === 'en' ? '/' : `/${code}/`));
  await page.locator('.chat-lang>summary').waitFor();
}

test.skipIf(skip)('a change of language keeps the open chat, the typed text and the file, there and back', async () => {
  const browser = await chromium.launch({executablePath});
  try {
    const page = await open(browser, '/', {width: 1280, height: 800});
    const box = page.locator('[contenteditable=true]');
    await box.fill('capital of France?');
    await box.press('Enter');
    await page.getByText('Paris is the capital.').first().waitFor();
    await box.fill('and of Spain?');
    await page.locator('input[type=file][multiple]').first().setInputFiles({name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('Madrid')});
    await page.getByText('notes.txt').first().waitFor();
    for (const code of ['de', 'en']) {
      await choose(page, code);
      await page.getByText('Paris is the capital.').first().waitFor();
      await page.waitForFunction(() => document.querySelector('[contenteditable=true]').innerText.trim() === 'and of Spain?');
      await page.getByText('notes.txt').first().waitFor();
    }
    // Taken once: a later reload does not bring the text back.
    expect(await page.evaluate(() => sessionStorage.getItem('chat_lang_move'))).toBe(null);
  } finally { await browser.close(); }
}, 60000);

test.skipIf(skip)('on a phone held sideways every language can be reached', async () => {
  const browser = await chromium.launch({executablePath});
  try {
    const page = await open(browser, '/', {width: 844, height: 390});
    await page.locator('.chat-lang>summary').click();
    const last = page.locator('.chat-lang a').last();
    await last.scrollIntoViewIfNeeded();
    const box = await last.boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual(390);
  } finally { await browser.close(); }
}, 60000);

test('the row for English is called English in every language', async () => {
  for (const [code] of LANG_PAGES.filter(([c]) => c !== 'en')) {
    const mod = await import(`../src/i18n-${code}.js`);
    expect([code, mod[code.toUpperCase()].English]).toEqual([code, 'English']);
  }
});

test('files too big for the storage of the tab never cost the typed text', () => {
  const kept = {};
  const store = {getItem: (k) => kept[k] ?? null, removeItem: (k) => { delete kept[k]; }, setItem: (k, v) => { if (v.length > 200) throw new Error('quota'); kept[k] = v; }};
  expect(keepForLang({chat: 'c1', text: 'hello', files: [{name: 'a', data: 'x'.repeat(500)}]}, store)).toBe(true);
  expect(takeFromLang(store)).toEqual({chat: 'c1', text: 'hello', files: []});
  expect(takeFromLang(store)).toBe(null);
});

test.skipIf(skip).each(['de', 'ar', 'uk'])('words typed into the message box are never translated: /%s/', async (code) => {
  const browser = await chromium.launch({executablePath});
  try {
    const page = await open(browser, `/${code}/`, {width: 1280, height: 800});
    const box = page.locator('[contenteditable=true]');
    // Each of these words is also a label on the page, so the translator knows it.
    const typed = 'Copy Send Build this house from the file';
    await box.click();
    for (const word of typed.split(' ')) {
      await page.keyboard.type(`${word} `, {delay: 30});
      await page.waitForTimeout(60);
    }
    expect((await box.innerText()).trim()).toBe(typed);
    // The page itself is still translated.
    expect(await page.locator('h1.greet').innerText()).not.toBe('Describe a website or app. Get a live link.');
  } finally { await browser.close(); }
}, 30000);
