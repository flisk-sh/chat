// "Take your time": the long answer under the quick one, and "Switch to this answer" (docs/adr/0002).
import {test, expect} from 'bun:test';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {withLongAnswer} from '../web/src/openui-chat.js';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const asset = (name) => fileURLToPath(new URL('../web/dist/' + name, import.meta.url));
const skip = !existsSync(executablePath) || !existsSync(asset('app.js'));
const u = (content, more) => ({role: 'user', content, ...more}), a = (content) => ({role: 'assistant', content});

test('the long answer takes the place of its own quick answer in the history, and of no other', () => {
  const turns = [{task: 'one'}, {task: 'two'}], msgs = [u('one', {publishedPage: 'old'}), a('1'), u('two'), a('2')];
  expect(withLongAnswer(msgs, turns, 0, a('long'))).toEqual([u('one'), a('long'), u('two'), a('2')]);
  expect(withLongAnswer(msgs, turns, 1, a('long'), 'page')).toEqual([msgs[0], a('1'), u('two', {publishedPage: 'page'}), a('long')]);
  // The quick answer failed (a question alone), or was stopped (nothing saved).
  expect(withLongAnswer([u('one'), u('two'), a('2')], turns, 0, a('long'))).toEqual([u('one'), a('long'), u('two'), a('2')]);
  expect(withLongAnswer(msgs.slice(0, 2), turns, 1, a('long'))).toEqual([msgs[0], a('1'), u('two'), a('long')]);
});

// Opens the page with a stand-in /api/run: `reply(long, task)` gives {events, wait}.
async function withPage(reply, options, fn) {
  const browser = await chromium.launch({executablePath});
  try {
    const page = await browser.newPage(options);
    page.setDefaultTimeout(8000);
    const tasks = [];
    await page.route('**/*', async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/run') {
        const {task} = route.request().postDataJSON(), long = task.includes('Take your time: plan first');
        tasks.push(task);
        const {events, wait} = reply(long, task);
        if (wait) await wait;
        return route.fulfill({contentType: 'application/x-ndjson', body: [...events, {type: 'done'}].map((e) => JSON.stringify(e) + '\n').join('')}).catch(() => {});
      }
      if (['/', '/app.js', '/app.css'].includes(path)) return route.fulfill({path: asset(path === '/' ? 'index.html' : path.slice(1))});
      return route.fulfill({json: {}});
    });
    await page.goto('http://localhost/');
    const box = page.locator('.astryx-chat-composer-input [contenteditable]').first();
    const saved = () => page.evaluate(() => (JSON.parse(localStorage.getItem('chat_history_v1') || '[]')[0]?.msgs || []).map((m) => m.content));
    await fn({page, box, tasks, saved, pill: page.locator('[role=button][aria-live]'), swap: page.getByRole('button', {name: /^Switch to this answer/})});
  } finally { await browser.close(); }
}
const say = (text) => ({events: [{type: 'answer', text}]});

test.skipIf(skip)('switching with a draft in the box keeps the draft, saves the long answer, and Try again offers a new long answer', async () => {
  let quick = 'Quick one.';
  await withPage((long) => say(long ? 'Long one.' : quick), {}, async ({page, box, tasks, saved, swap}) => {
    await box.fill('/long Plan a bakery');
    await box.press('Enter');
    await swap.waitFor();
    await box.fill('my draft');
    await box.press('Alt+Enter');
    await swap.waitFor({state: 'hidden'});
    expect(await box.innerText()).toBe('my draft');
    expect(tasks.length).toBe(2);
    expect(await saved()).toEqual(['Plan a bakery', 'Long one.']);
    quick = 'Second try.';
    await page.getByRole('button', {name: 'Try again'}).last().click();
    await page.getByText('Second try.', {exact: true}).last().waitFor();
    // The old "Showing the long answer" is gone: the turn is sent the way it was first sent, so a new long answer is offered.
    await swap.waitFor();
    expect(await page.getByText('Showing the long answer').count()).toBe(0);
    expect(tasks.length).toBe(4);
  });
}, 45000);

test.skipIf(skip)('a long answer that failed is not offered', async () => {
  await withPage((long) => (long ? {events: [{type: 'error', error: 'The free AI is busy.', kind: 'busy'}]} : say('Quick one.')), {}, async ({page, box, swap}) => {
    await box.fill('/long Plan a bakery');
    await box.press('Enter');
    await page.getByRole('button', {name: 'The long answer did not finish'}).waitFor();
    expect(await swap.count()).toBe(0);
  });
}, 45000);

test.skipIf(skip)('a long answer that comes first waits for the quick one; on a phone the button shows no keys and the focus stays on the answer', async () => {
  let finish;
  const wait = new Promise((r) => { finish = r; });
  await withPage((long) => (long ? say('Long one.') : {...say('Quick one.'), wait}), {viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true}, async ({page, box, saved, swap}) => {
    await box.fill('/long Plan a bakery');
    await page.getByRole('button', {name: 'Send', exact: true}).click();
    await page.getByText('Long answer is cooking…').waitFor();
    await page.waitForTimeout(800);
    expect(await swap.count()).toBe(0);
    finish();
    await swap.waitFor();
    expect((await swap.innerText()).trim()).toBe('Switch to this answer');
    await swap.click();
    await swap.waitFor({state: 'hidden'});
    expect(await page.evaluate(() => document.activeElement.getAttribute('aria-label'))).toBe('Showing the long answer');
    expect(await saved()).toEqual(['Plan a bakery', 'Long one.']);
  });
}, 45000);
