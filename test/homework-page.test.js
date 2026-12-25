// Homework from photos in the real page, in Ukrainian (docs/adr/0007 to 0012): ten heavy photos of readable pages are made smaller, one
// press sends them, the next question has them again, and a line that breaks off ends in an error with a button to try again.
import {expect, test} from 'bun:test';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright';
import {renderPages} from '../evals/homework/render.mjs';
import {UK} from '../src/i18n-uk.js';
import {handle} from '../src/index.js';
import {newAnonLogin} from '../src/session.js';
import {makeSession} from './sessions.js';
import {overlaps} from '../scripts/phone-overlaps.mjs';
import {keepLines} from '../web/src/keep-lines.js';
import {readTry} from '../web/src/homework-try.js';
import {PHOTO_BUDGET, PHOTO_KEEP, PHOTO_MAX_BYTES, photoShare} from '../web/src/shrink-photo.js';

const executablePath = process.env.CHROMIUM_PATH || chromium.executablePath();
const ORIGIN = 'https://chat.test';
const BUSY_NOTE = 'Still working on the last question. Wait for the answer, or press Stop.';

test('one photo may be big, ten together stay in the budget, however they are picked', () => {
  expect(photoShare({used: 0, picking: 1, free: 9})).toBe(750_000);
  expect(photoShare({used: 0, picking: 1, free: 0})).toBe(PHOTO_MAX_BYTES);
  expect(photoShare({used: 0, picking: 10, free: 0})).toBe(PHOTO_BUDGET / 10);
  let used = 0;
  for (let i = 0; i < 10; i++) used += photoShare({used, picking: 1, free: 9 - i});
  expect(used).toBeLessThanOrEqual(PHOTO_BUDGET);
  expect(photoShare({used: 9e9, picking: 1, free: 0})).toBe(PHOTO_KEEP);
});

const USAGE = [{key: 'pictures', used: 0, limit: 6}, {key: 'tasks', used: 10, limit: 10}, {key: 'talk', used: 0, limit: 30}, {key: 'computer', used: 0, limit: 10}];

// The shared Flisk bar is 65px high on a phone. Without it the tests saw a title that a person did not (docs/DESIGN.md).
const BAR = `(function go(){if(!document.body)return setTimeout(go,10);const d=document.createElement('div');d.style.cssText='height:65px;position:relative;z-index:2147483000;background:#123';document.body.prepend(d);})()`;

// The page as the server gives it, with only /api/ answered here.
async function open(browser, path, lang, reply, homework = '1', viewport = null) {
  const env = {PUBLIC_ORIGIN: ORIGIN, SESSION_SECRET: 's', HOMEWORK: homework};
  const cookie = (await makeSession(env, newAnonLogin())).split(';')[0];
  const page = await browser.newPage({viewport: viewport || {width: 390, height: 844}, locale: lang, hasTouch: !!viewport});
  page.setDefaultTimeout(8000);
  const sent = [];
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.href === 'https://flisk.si/assets/bar.js') return route.fulfill({contentType: 'text/javascript', body: BAR});
    if (url.origin !== ORIGIN) return route.abort();
    if (url.pathname === '/api/run') { sent.push(route.request().postDataJSON()); await reply.wait; return route.fulfill({contentType: 'application/x-ndjson', body: reply.now}); }
    if (url.pathname === '/settings/data') return route.fulfill({json: {usage: USAGE}});
    if (url.pathname.startsWith('/api/')) return route.fulfill({json: {}});
    const res = await handle(new Request(url, {headers: {cookie}}), env, {fetchImpl: async () => Response.json({})});
    return route.fulfill({status: res.status, headers: Object.fromEntries([...res.headers].filter(([k]) => k !== 'content-security-policy')), body: Buffer.from(await res.arrayBuffer())});
  });
  await page.goto(ORIGIN + path);
  await page.locator('input[type=file][multiple]').first().waitFor({state: 'attached'});
  return {page, sent};
}
const LAUNCH = {executablePath, args: ['--disable-features=MacAppCodeSignClone']};
const skip = !existsSync(executablePath);
const line = (...events) => events.map((e) => JSON.stringify(e) + '\n').join('');

test.skipIf(skip)('ten pages on a phone in Ukrainian: attach, press, give the measurements, a broken line, drop the photos', async () => {
  const browser = await chromium.launch(LAUNCH);
  try {
    const reply = {now: line({type: 'answer', text: '| l, м | t, с |\n|---|---|\n| 0,25 | — |\n\nВиміряй час t.'}, {type: 'done'})};
    const [{page, sent}, photos] = await Promise.all([open(browser, '/uk/', 'uk-UA', reply), renderPages(browser, {scale: 2.4, quality: 96})]);
    // As heavy as a phone photo: ten of them are far over the 5 MB of a message.
    expect(photos).toHaveLength(10);
    expect(photos.reduce((n, p) => n + p.buffer.length, 0)).toBeGreaterThan(12_000_000);
    const button = (name) => page.getByRole('button', {name, exact: true});
    const ways = ['Solve it for me', 'Show two ways', 'Solve it with me'].map((k) => UK[k]);
    await page.locator('input[type=file][multiple]').first().setInputFiles(photos);
    await button(ways[0]).waitFor({timeout: 60000});
    for (const name of ways) {
      const box = await button(name).boundingBox();
      expect(box.x >= 0 && box.x + box.width <= 390).toBe(true);
    }
    await page.getByText(UK['Homework in the photos?']).waitFor();
    // The attached pages do not push the answer modes out of their row.
    expect((await page.getByRole('radiogroup').first().boundingBox()).height).toBeLessThan(60);
    if (process.env.HOMEWORK_SHOT) await page.screenshot({path: process.env.HOMEWORK_SHOT + '-1.png'});
    await button(ways[0]).click();
    await page.getByText('Виміряй час t.').first().waitFor();
    expect(sent[0].homework).toEqual({way: 'solve', again: false, ui: 'uk'});
    expect(sent[0].task).toBe(ways[0]);
    expect(sent[0].files.map((f) => f.name)).toEqual(photos.map((p) => p.name));
    const sizes = sent[0].files.map((f) => f.content.length * 0.75);
    expect(sizes.reduce((a, b) => a + b, 0)).toBeLessThan(PHOTO_BUDGET * 1.1);
    // Still readable: a page is at least 1500 pixels high.
    const high = await page.evaluate((all) => Promise.all(all.map(async (c) => (await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + c)).blob())).height)), sent[0].files.map((f) => f.content));
    expect(Math.min(...high)).toBeGreaterThan(1500);
    if (process.env.HOMEWORK_SHOT) for (const f of sent[0].files) await Bun.write(process.env.HOMEWORK_SHOT + '-small-' + f.name, Buffer.from(f.content, 'base64'));

    // The person gives the measurements. The photos go along, and the page says that it keeps them.
    const kept = page.getByText(UK['Photos kept for your next question']);
    await kept.waitFor();
    const box = page.locator('.astryx-chat-composer-input [contenteditable], .astryx-chat-composer-input textarea').first();
    reply.now = line({type: 'thinking', step: 1, of: 1}, {type: 'delta', text: 'половина відповіді'});
    await box.fill('10,1 с, 14,3 с і 18,2 с, заповни таблицю 1');
    await box.press('Enter');
    // The line broke off: the words stay, an error is shown in Ukrainian, and the retry sends the same photos.
    await page.getByText(UK['The answer stopped before it was finished. Press Try again.']).first().waitFor();
    if (process.env.HOMEWORK_SHOT) await page.screenshot({path: process.env.HOMEWORK_SHOT + '-2.png'});
    expect(await page.getByText('половина відповіді').first().isVisible()).toBe(true);
    expect([sent[1].homework, sent[1].files.length]).toEqual([{way: 'solve', again: true, ui: 'uk'}, 10]);
    expect(sent[1].history.some((m) => m.content.includes('0,25'))).toBe(true);
    reply.now = line({type: 'answer', text: 'таблиця готова'}, {type: 'done'});
    await button(UK['Try again']).first().click();
    await page.getByText('таблиця готова').first().waitFor();
    expect([sent[2].homework, sent[2].files.length]).toEqual([{way: 'solve', again: true, ui: 'uk'}, 10]);

    // Dropped photos do not go along any more.
    await page.locator('.astryx-chat-composer').getByRole('button').filter({has: page.locator('svg')}).first().waitFor();
    await kept.locator('xpath=ancestor-or-self::*[.//button][1]').locator('button').last().click();
    await kept.waitFor({state: 'hidden'});
    await box.fill('дякую');
    await box.press('Enter');
    for (let i = 0; i < 100 && sent.length < 4; i++) await Bun.sleep(50);
    expect([sent[3].homework, sent[3].files]).toEqual([undefined, []]);
  } finally { await browser.close(); }
}, 120000);

test.skipIf(skip)('in English the same choices are in English; switched off, a photo brings none (docs/adr/0012)', async () => {
  const browser = await chromium.launch(LAUNCH);
  try {
    const [en, off] = await Promise.all([open(browser, '/', 'en-US', {now: ''}), open(browser, '/', 'en-US', {now: ''}, '0')]);
    const photo = {name: 'p.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('/9j/4AAQSkZJRg==', 'base64')};
    for (const {page} of [en, off]) await page.locator('input[type=file][multiple]').first().setInputFiles([photo]);
    await en.page.getByRole('button', {name: 'Solve it for me', exact: true}).waitFor();
    await off.page.getByText('p.jpg').first().waitFor();
    expect(await off.page.getByRole('button', {name: 'Solve it for me', exact: true}).count()).toBe(0);
  } finally { await browser.close(); }
}, 40000);

test.skipIf(skip)('the wait is in words, a press while it works is answered, and the menus are in Ukrainian with no keys on a phone (docs/adr/0019)', async () => {
  const browser = await chromium.launch(LAUNCH);
  try {
    let go;
    const reply = {now: line({type: 'answer', text: 'Готовий розв’язок'}, {type: 'done'}), wait: new Promise((r) => { go = r; })};
    const {page, sent} = await open(browser, '/uk/', 'uk-UA', reply, '1', {width: 390, height: 844});
    const photo = {name: 'p.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('/9j/4AAQSkZJRg==', 'base64')};
    const solve = page.getByRole('button', {name: UK['Solve it for me'], exact: true});
    const attach = () => page.locator('input[type=file][multiple]').first().setInputFiles([photo]);
    await attach();
    await solve.click();
    await page.getByText(UK['Sending the photos']).first().waitFor();
    await attach();
    await solve.click();
    await page.getByText(UK['Still working on the last question. Wait for the answer, or press Stop.']).waitFor();
    await page.getByRole('button', {name: UK['Close message'], exact: true}).waitFor();
    if (process.env.HOMEWORK_SHOT) await page.screenshot({path: process.env.HOMEWORK_SHOT + '-busy.png'});
    expect(sent.length).toBe(1);
    go();
    await page.getByText('Готовий розв’язок').first().waitFor();
    for (const [name, items] of [['More actions for this message', ['Copy', 'Edit and resend', 'Send again']], ['More actions for this answer', ['Copy', 'Copy as Markdown', 'Download as .md', 'Quote in message', 'Try again']]]) {
      await page.getByRole('button', {name: UK[name], exact: true}).first().click();
      const menu = page.locator('dialog[open]').filter({hasText: UK[items.at(-1)]});
      await menu.waitFor();
      const words = await menu.innerText();
      for (const item of items) expect(words).toContain(UK[item]);
      expect(words.replace('Markdown', '').replace('.md', '')).not.toMatch(/[A-Za-z]/);
      if (process.env.HOMEWORK_SHOT) await page.waitForTimeout(700);
      if (process.env.HOMEWORK_SHOT) await page.screenshot({path: `${process.env.HOMEWORK_SHOT}-menu-${items.length}.png`});
      await page.keyboard.press('Escape');
      await menu.waitFor({state: 'hidden'});
    }
  } finally { await browser.close(); }
}, 60000);

test.skipIf(skip)('a choice pressed while more photos are being made smaller waits for them', async () => {
  const browser = await chromium.launch(LAUNCH);
  try {
    const {page, sent} = await open(browser, '/', 'en-US', {now: line({type: 'answer', text: 'x = 4'}, {type: 'done'})});
    const input = page.locator('input[type=file][multiple]').first();
    const photo = (name, buffer) => ({name, mimeType: 'image/jpeg', buffer});
    await input.setInputFiles([photo('first.jpg', Buffer.from('/9j/4AAQSkZJRg==', 'base64'))]);
    const solve = page.getByRole('button', {name: 'Solve it for me', exact: true});
    await solve.waitFor();
    // The big photo stays unopened until the choice was pressed.
    await page.evaluate(() => { const real = window.createImageBitmap; window.createImageBitmap = async (...a) => { window.opening = true; await new Promise((r) => { window.openPhoto = r; }); return real(...a); }; });
    await input.setInputFiles([photo('second.jpg', Buffer.concat([Buffer.from('/9j/4AAQSkZJRg==', 'base64'), Buffer.alloc(1_000_000)]))]);
    await page.waitForFunction(() => window.opening);
    await solve.click();
    await page.waitForTimeout(300);
    expect(sent.length).toBe(0);
    await page.evaluate(() => window.openPhoto());
    await page.getByText('x = 4').first().waitFor();
    expect(sent.map((s) => [s.homework.way, s.task, s.files.map((f) => f.name)])).toEqual([['solve', 'Solve it for me', ['first.jpg', 'second.jpg']]]);
  } finally { await browser.close(); }
}, 40000);

test('every status of homework is in Ukrainian and in the other languages', async () => {
  const {langScript} = await import('../src/i18n-script.js');
  for (const [code, name] of [['uk', 'UK'], ['de', 'DE'], ['fr', 'FR'], ['es', 'ES'], ['nl', 'NL'], ['da', 'DA'], ['tr', 'TR'], ['ar', 'AR'], ['hi', 'HI'], ['ja', 'JA'], ['zh', 'ZH']]) {
    const m = await import(`../src/i18n-${code}.js`);
    const window = {}, el = {dataset: {}, style: {}, appendChild() {}, addEventListener() {}};
    new Function('window', 'document', 'localStorage', 'MutationObserver', langScript(code, m[name], m[name + '_PATTERNS'], true))(window, {readyState: 'loading', addEventListener() {}, documentElement: el, body: el}, {getItem: () => ''}, class {});
    for (const s of ['Sending the photos', 'Photos received: 6. Waiting for the AI', 'a is busy, switching to b', 'Every free model is busy, trying again in 15 s', 'Asking the free AI again', 'The AI is reading and solving', 'Writing the solution', 'part 2 of 6', 'part 2', 'Answered by x · switched model 3 times', 'step 2 of 8', 'Edit and resend', 'Send again', BUSY_NOTE]) expect([code, s, window.__t(s) !== s]).toEqual([code, s, true]);
  }
});

test.skipIf(skip)('a wide table scrolls by itself and never cuts the words beside it', async () => {
  const browser = await chromium.launch(LAUNCH);
  try {
    const row = (c) => `| ${Array(7).fill(c).join(' | ')} |`;
    const reply = {now: line({type: 'answer', text: `${'Довге речення про маятник, яке займає кілька рядків на екрані. '.repeat(4)}\n\n${row('Теоретичний')}\n${row('---')}\n${row('10…15')}`}, {type: 'done'})};
    const {page} = await open(browser, '/uk/', 'uk-UA', reply, '1', {width: 390, height: 844});
    await page.locator('input[type=file][multiple]').first().setInputFiles([{name: 'p.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('/9j/4AAQSkZJRg==', 'base64')}]);
    await page.getByRole('button', {name: UK['Solve it for me'], exact: true}).click();
    await page.locator('table').first().waitFor();
    const got = await page.evaluate(() => { const t = document.querySelector('table'), s = t.closest('.astryx-table-scroll-wrapper'), p = [...document.querySelectorAll('.ans-wrap')].at(-1); return {right: Math.round(p.getBoundingClientRect().right), left: Math.round(s.getBoundingClientRect().left), scrolls: s.scrollWidth > s.clientWidth}; });
    expect(got.right).toBeLessThanOrEqual(390);
    expect(got.left).toBeGreaterThanOrEqual(0);
    expect(got.scrolls).toBe(true);
  } finally { await browser.close(); }
}, 40000);

// docs/DESIGN.md: what a tester could not read on a phone on 2026-12-24.
test.skipIf(skip)('an answer can be read on a phone: the whole width, each step on its line, numbers in one piece, no planet behind it', async () => {
  const browser = await chromium.launch(LAUNCH);
  try {
    const text = `## Завдання 1\n\nФормула періоду маятника записана нижче, і цей рядок довший за один рядок екрана.\n\nsin 49° = 0,7547\nsin 98° = 0,9903\ng = 9,8091 м/с²\n\n| Серія | l, м | Кут, ° | n | t, с | T, с | T теор., с |\n|---|---|---|---|---|---|---|\n| Завд. 1 | ≥ 0,50 | 15…20 | 10…15 | — | — | 1,42 |`;
    const {page} = await open(browser, '/uk/', 'uk-UA', {now: line({type: 'model', name: 'particle-1 (OpenRouter, free)'}, {type: 'answer', text}, {type: 'done'})}, '1', {width: 390, height: 844});
    await page.locator('input[type=file][multiple]').first().setInputFiles([1, 2, 3].map((n) => ({name: `IMG_204${n}.jpeg`, mimeType: 'image/jpeg', buffer: Buffer.from('/9j/4AAQSkZJRg==', 'base64')})));
    await page.getByText('Фото 3', {exact: true}).waitFor();
    await page.getByRole('button', {name: 'Видалити Фото 3', exact: true}).waitFor();
    await page.getByRole('button', {name: UK['Solve it for me'], exact: true}).click();
    await page.locator('table').first().waitFor();
    await page.waitForTimeout(1500);
    const got = await page.evaluate(() => {
      const ai = document.querySelector('.turn-ai'), p = [...ai.querySelectorAll('.astryx-markdown *')].filter((e) => !e.closest('table') && [...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim()));
      const long = p.find((e) => e.textContent.includes('довший')), steps = p.find((e) => e.textContent.includes('sin 49'));
      const tds = [...ai.querySelectorAll('td')];
      return {width: long.getBoundingClientRect().width, size: parseFloat(getComputedStyle(long).fontSize), breaks: steps.querySelectorAll('br').length, tall: Math.max(...tds.map((e) => e.getBoundingClientRect().height)),
        planet: [getComputedStyle(document.body, '::before').opacity, getComputedStyle(document.querySelector('.earthc') || document.body).opacity].map(Number), words: ai.innerText};
    });
    expect(got.width).toBeGreaterThanOrEqual(350);
    expect(got.size).toBe(17);
    expect(got.breaks).toBe(2);
    expect(got.tall).toBeLessThan(45);
    if (await page.evaluate(() => document.documentElement.dataset.scheme === 'earth')) expect(Math.min(...got.planet)).toBeLessThan(0.1);
    expect(got.words).not.toContain('particle');
    await page.getByText('📎 3').waitFor();
  } finally { await browser.close(); }
}, 40000);

test.skipIf(skip)('on every phone the title of the first screen is whole, below the Flisk bar and the top bar', async () => {
  const browser = await chromium.launch(LAUNCH);
  try {
    for (const [width, height] of [[375, 547], [393, 659], [320, 568], [390, 844]]) for (const path of ['/uk/', '/uk/?homework=try']) {
      const {page} = await open(browser, path, 'uk-UA', {now: ''}, '0', {width, height});
      await page.waitForFunction(() => getComputedStyle(document.documentElement).getPropertyValue('--fbar') === '65px');
      await page.waitForTimeout(300);
      const got = await page.evaluate(() => { const at = (css) => document.querySelector(css).getBoundingClientRect(); return {bar: at('.chat-head').bottom, title: at('.greet').top, end: at('.greet').bottom, first: at('.start button').bottom, box: at('.astryx-chat-composer').top}; });
      expect([width, height, path, got.title >= got.bar, got.end < got.box, got.first <= got.box]).toEqual([width, height, path, true, true, true]);
      await page.close();
    }
  } finally { await browser.close(); }
}, 60000);

test('lines stay lines, and Markdown stays Markdown', () => {
  expect(keepLines('a = 1\nb = 2\n\nc')).toBe('a = 1  \nb = 2\n\nc');
  for (const same of ['# Title\ntext', 'text\n- item', 'text\n1. item', 'Title\n---', '```\na\nb\n```', 'text\n| a |', '    code\n    more', '']) expect(keepLines(same)).toBe(same);
  expect(keepLines('| ≥ 50 см | 10…15 | a long cell of words |\n|---|:--|---|')).toBe('| ≥\u00a050\u00a0см | 10\u2060…\u206015 | a long cell of words |\n|---|:--|---|');
  expect(keepLines('1. Період:\n    a = 1\n    b = 2')).toBe('1. Період:  \n    a = 1  \n    b = 2');
  expect(keepLines('| `a b` | c |')).toBe('| `a b` | c |');
});

test('who is a tester (docs/adr/0017)', () => {
  const m = {}, o = {on: false, get: (k) => m[k] || '', set: (k, v) => { m[k] = v; }};
  expect(readTry('', o)).toBe(false);
  expect(readTry('?homework=try', o)).toBe(true);
  expect(readTry('', o)).toBe(true);
  expect(readTry('', {...o, on: true})).toBe(false);
  expect(readTry('?homework=off', o)).toBe(false);
  expect(readTry('', o)).toBe(false);
});

test.skipIf(skip)('the tester link turns it on in one browser, says so in Ukrainian, and it stays on (docs/adr/0017)', async () => {
  const browser = await chromium.launch(LAUNCH);
  try {
    const {page, sent} = await open(browser, '/uk/?homework=try', 'uk-UA', {now: line({type: 'answer', text: 'готово'}, {type: 'done'})}, '0');
    const photo = {name: 'p.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('/9j/4AAQSkZJRg==', 'base64')};
    const button = page.getByRole('button', {name: UK['Solve it for me'], exact: true});
    await page.locator('input[type=file][multiple]').first().setInputFiles([photo]);
    await page.getByText(UK['You are testing homework. Check the answers before you copy them.']).waitFor();
    const box = await button.boundingBox();
    expect(box.x >= 0 && box.x + box.width <= 390).toBe(true);
    if (process.env.HOMEWORK_SHOT) await page.screenshot({path: process.env.HOMEWORK_SHOT + '-try.png'});
    await button.click();
    await page.getByText('готово').first().waitFor();
    expect(sent[0].homework).toEqual({way: 'solve', again: false, ui: 'uk', trial: true});
    await page.goto(ORIGIN + '/uk/');
    await page.locator('input[type=file][multiple]').first().setInputFiles([photo]);
    await button.waitFor();
  } finally { await browser.close(); }
}, 60000);

// A person on an iPhone could not read the + menu: every card was squeezed to 44px and its words lay over the next card. The tests above
// put files straight into the input and never opened it (docs/adr/0018).
for (const [name, viewport] of [['iPhone SE', {width: 375, height: 667}], ['iPhone SE in Safari', {width: 375, height: 547}], ['iPhone 15', {width: 393, height: 852}], ['iPhone 15 in Safari', {width: 393, height: 659}]]) {
  test.skipIf(skip)(`${name}: the first screen offers the photos, and the + menu can be read`, async () => {
    const browser = await chromium.launch(LAUNCH);
    try {
      const {page} = await open(browser, '/uk/?homework=try', 'uk-UA', {now: ''}, '0', viewport);
      const shot = (n) => process.env.HOMEWORK_SHOT && page.screenshot({path: `${process.env.HOMEWORK_SHOT}-${viewport.width}x${viewport.height}-${n}.png`});
      const title = page.getByRole('heading', {name: UK['Take photos of your homework']});
      await title.waitFor();
      await page.waitForTimeout(600);
      await shot('start');
      // The title is whole: under the top bar and above the message box.
      const [bar, head, box] = await Promise.all([page.locator('.chat-head').boundingBox(), title.boundingBox(), page.locator('.astryx-chat-composer').boundingBox()]);
      expect(head.y).toBeGreaterThanOrEqual(bar.y + bar.height);
      expect(head.y + head.height).toBeLessThan(box.y);
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', {name: UK['Add photos'], exact: true}).click()]);
      expect(chooser.isMultiple()).toBe(true);
      // Nothing lies over the send button.
      expect(await page.locator('#langsw').isVisible()).toBe(false);

      await page.locator('.astryx-chat-composer button[aria-haspopup]').first().click();
      const menu = page.locator('dialog .astryx-dropdown-menu').first();
      await menu.getByText(UK['Attach files']).first().waitFor();
      await page.getByText('вичерпано', {exact: true}).first().waitFor();
      await page.waitForTimeout(600);
      await shot('plus');
      // Attach files is on the screen at once, without scrolling the menu.
      const row = await menu.getByText(UK['Attach files']).first().boundingBox();
      expect(row.y + row.height).toBeLessThan(viewport.height);
      const bad = await page.evaluate(overlaps);
      expect(bad.out).toEqual([]);
      expect(bad.count).toBeGreaterThan(8);
    } finally { await browser.close(); }
  }, 60000);
}
