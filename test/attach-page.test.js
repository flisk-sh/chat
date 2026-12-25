// Attaching files in the real page: a message sent while its photo is still being made smaller waits for the photo, and a long file
// name never pushes its remove button or Send off a phone.
import {expect, test} from 'bun:test';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright';
import {handle} from '../src/index.js';
import {newAnonLogin} from '../src/session.js';
import {makeSession} from './sessions.js';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const skip = !existsSync(executablePath);
const ORIGIN = 'https://chat.test';
const BOX = '[aria-label="Message input"]';

async function open(browser, viewport) {
  const env = {PUBLIC_ORIGIN: ORIGIN, SESSION_SECRET: 's'};
  const cookie = (await makeSession(env, newAnonLogin())).split(';')[0];
  const page = await browser.newPage({viewport, hasTouch: viewport.width < 600, isMobile: viewport.width < 600});
  page.setDefaultTimeout(15000);
  const sent = [];
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== ORIGIN) return route.abort();
    if (url.pathname === '/api/run') { sent.push(route.request().postDataJSON()); return route.fulfill({contentType: 'application/x-ndjson', body: '{"type":"answer","text":"A picture."}\n{"type":"done"}\n'}); }
    if (url.pathname.startsWith('/api/') || url.pathname === '/settings/data') return route.fulfill({json: {}});
    const res = await handle(new Request(url, {headers: {cookie}}), env, {fetchImpl: async () => Response.json({})});
    return route.fulfill({status: res.status, headers: Object.fromEntries([...res.headers].filter(([k]) => k !== 'content-security-policy')), body: Buffer.from(await res.arrayBuffer())});
  });
  await page.goto(ORIGIN + '/');
  await page.locator(BOX).waitFor();
  return {page, sent};
}

// Pastes a file; the photo is opened only when window.letGo() is called, as if it were a very big one.
const paste = (page, name, size, type) => page.evaluate(([name, size, type, sel]) => {
  const real = window.createImageBitmap;
  const gate = new Promise((ok) => { window.letGo = ok; });
  window.createImageBitmap = async () => { await gate; window.createImageBitmap = real; throw new Error('not a real photo'); };
  const d = new DataTransfer();
  d.items.add(new File([new Uint8Array(size)], name, {type}));
  document.querySelector(sel).dispatchEvent(new ClipboardEvent('paste', {clipboardData: d, bubbles: true, cancelable: true}));
}, [name, size, type, BOX]);

test.skipIf(skip)('a message sent while its photo is being read waits for the photo and is sent once', async () => {
  const browser = await chromium.launch({executablePath});
  try {
    const {page, sent} = await open(browser, {width: 1280, height: 800});
    await page.locator(BOX).click();
    await page.keyboard.type('What is in this picture?');
    await paste(page, 'photo.jpg', 2_000_000, 'image/jpeg');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    expect(sent).toHaveLength(0);
    const held = page.getByText('Your message goes out when the photos are ready.');
    expect(await held.count()).toBe(1);
    expect(await page.locator(BOX).innerText()).toContain('What is in this picture?');
    await page.keyboard.press('Enter');
    await page.evaluate(() => window.letGo());
    await page.getByText('A picture.').first().waitFor();
    expect(sent.map((s) => [s.task, s.files.map((f) => f.name)])).toEqual([['What is in this picture?', ['photo.jpg']]]);
    expect(await held.count()).toBe(0);
    expect((await page.locator(BOX).innerText()).trim()).toBe('');

    // A photo that is turned away does not send the words without it.
    await page.locator(BOX).click();
    await page.keyboard.type('And this one?');
    await paste(page, 'huge.jpg', 6_000_000, 'image/jpeg');
    await page.keyboard.press('Enter');
    await page.evaluate(() => window.letGo());
    await page.getByText('huge.jpg is 6 MB.').first().waitFor();
    await page.waitForTimeout(300);
    expect(sent).toHaveLength(1);
    expect(await page.locator(BOX).innerText()).toContain('And this one?');
  } finally { await browser.close(); }
}, 60000);

test.skipIf(skip)('a file with a long name leaves its remove button and Send on the screen of a phone', async () => {
  const browser = await chromium.launch({executablePath});
  try {
    for (const width of [390, 320]) {
      const {page} = await open(browser, {width, height: 844});
      await page.locator('input[type=file][multiple]').first().setInputFiles({name: 'a_very_long_file_name_for_the_history_project_final_version_2026.txt', mimeType: 'text/plain', buffer: Buffer.from('x')});
      const remove = page.getByRole('button', {name: /^Remove a_very_long/});
      await remove.waitFor();
      const box = await remove.boundingBox();
      expect(box.x + box.width).toBeLessThanOrEqual(width - 16);
      const send = await page.getByRole('button', {name: 'Send', exact: true}).boundingBox();
      expect(send.x + send.width).toBeLessThanOrEqual(width - 16);
      await remove.click();
      await remove.waitFor({state: 'detached'});
      await page.close();
    }
  } finally { await browser.close(); }
}, 60000);
