// The actions on a chat in the sidebar, pressed in the real page: Undo on a phone, and every action while an answer runs.
import {expect, test} from 'bun:test';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright';
import {handle} from '../src/index.js';
import {newAnonLogin} from '../src/session.js';
import {makeSession} from './sessions.js';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const skip = !existsSync(executablePath);
const ORIGIN = 'https://chat.test';
const CHATS = [0, 1].map((i) => ({id: 'c100' + i, at: Date.now() - i * 1000, title: 'Old chat ' + i, msgs: [{role: 'user', content: 'Question ' + i}, {role: 'assistant', content: 'Answer ' + i}]}));

// The page as the server gives it. An answer waits until answer() is called.
async function open(browser, phone = false) {
  const env = {PUBLIC_ORIGIN: ORIGIN, SESSION_SECRET: 's'};
  const cookie = (await makeSession(env, newAnonLogin())).split(';')[0];
  const context = await browser.newContext({viewport: phone ? {width: 390, height: 844} : {width: 1280, height: 800}, hasTouch: phone, isMobile: phone});
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  let answer;
  const wait = new Promise((r) => { answer = r; });
  await page.addInitScript((l) => localStorage.setItem('chat_history_v1', JSON.stringify(l)), CHATS);
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== ORIGIN) return route.abort();
    if (url.pathname === '/api/run') { await wait; return route.fulfill({contentType: 'application/x-ndjson', body: '{"type":"answer","text":"All about bees."}\n{"type":"done"}\n'}).catch(() => {}); }
    if (url.pathname.startsWith('/api/') || url.pathname === '/settings/data') return route.fulfill({json: {}});
    const res = await handle(new Request(url, {headers: {cookie}}), env, {fetchImpl: async () => Response.json({})});
    return route.fulfill({status: res.status, headers: Object.fromEntries([...res.headers].filter(([k]) => k !== 'content-security-policy')), body: Buffer.from(await res.arrayBuffer())});
  });
  await page.goto(ORIGIN + '/');
  await page.locator('[aria-label="Message input"]').first().waitFor();
  return {page, answer};
}

test.skipIf(skip)('on a phone Undo can be pressed after a delete, and the rows are 44px high', async () => {
  const browser = await chromium.launch({executablePath});
  try {
    const {page} = await open(browser, true);
    await page.getByRole('button', {name: 'Open navigation'}).tap();
    const more = page.getByRole('button', {name: 'Actions for chat: Old chat 1'});
    await more.waitFor();
    await page.waitForTimeout(500);
    for (const b of await page.locator('dialog .chat-row button').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await more.tap();
    await page.locator('dialog[open]').last().getByText('Delete', {exact: true}).tap();
    const undo = page.getByRole('button', {name: 'Undo'});
    await undo.tap();
    expect(await page.evaluate(() => JSON.parse(localStorage.chat_history_v1).length)).toBe(2);
  } finally { await browser.close(); }
}, 40000);

test.skipIf(skip)('a chat whose first answer runs stays in the list, keeps its new name and keeps its answer', async () => {
  const browser = await chromium.launch({executablePath});
  try {
    const {page, answer} = await open(browser);
    const names = () => page.locator('.chat-row').evaluateAll((all) => all.map((r) => r.querySelector('button').innerText.trim()));
    await page.locator('[aria-label="Message input"]').first().click();
    await page.keyboard.type('Tell me about bees');
    await page.keyboard.press('Enter');
    const mine = page.getByRole('button', {name: 'Tell me about bees', exact: true});
    await mine.waitFor();
    // Another chat is pinned: the running one does not leave the list.
    await page.getByRole('button', {name: 'Old chat 0', exact: true}).hover();
    await page.getByRole('button', {name: 'Pin chat: Old chat 0'}).click();
    await page.waitForTimeout(200);
    expect(await names()).toEqual(['Old chat 0', 'Tell me about bees', 'Old chat 1']);
    // A press on the open chat does not stop the answer.
    await mine.click();
    // The new name is there at once and stays, and the focus is on the row again.
    await mine.press('F2');
    await page.keyboard.type('My bees');
    await page.keyboard.press('Enter');
    await page.getByRole('button', {name: 'My bees', exact: true}).waitFor();
    // focusRow looks for up to a second, so a slow machine gets that long too.
    await page.waitForFunction(() => document.activeElement.closest('.chat-row'), null, {timeout: 3000}).catch(() => {});
    expect(await page.evaluate(() => document.activeElement.closest('.chat-row')?.innerText.trim().split('\n')[0])).toBe('My bees');
    answer();
    await page.getByText('All about bees.').first().waitFor();
    await page.waitForTimeout(200);
    expect(await names()).toEqual(['Old chat 0', 'My bees', 'Old chat 1']);
    const kept = await page.evaluate(() => JSON.parse(localStorage.chat_history_v1).find((c) => c.name === 'My bees').msgs.map((m) => m.content));
    expect(kept).toEqual(['Tell me about bees', 'All about bees.']);
  } finally { await browser.close(); }
}, 40000);
