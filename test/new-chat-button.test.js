// The New chat button, pressed in a real browser on the built page.
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const asset = (name) => fileURLToPath(new URL('../web/dist/' + name, import.meta.url));
const skip = !existsSync(executablePath) || !existsSync(asset('app.js'));
const lines = (...events) => events.map((e) => JSON.stringify(e)).join('\n') + '\n';
const SHOP = 'http://localhost/shop/1234567890abcdef';

async function withPage({scheme = 'earth', shop, ...options}, run) {
  const browser = await chromium.launch({executablePath});
  try {
    const context = await browser.newContext({colorScheme: 'light', permissions: ['clipboard-read', 'clipboard-write'], ...options});
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    await page.addInitScript((look) => localStorage.setItem('chat_scheme', look), scheme);
    await page.route('**/*', async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (['/', '/app.js', '/app.css'].includes(path)) return route.fulfill({path: asset(path === '/' ? 'index.html' : path.slice(1))});
      if (path === '/api/run') return route.fulfill({contentType: 'application/x-ndjson', body: lines({type: 'shopask', spec: {name: 'Tea shop'}}, {type: 'answer', text: 'No store yet? Make a preview first.'}, {type: 'done', ms: 5})});
      if (path === '/api/shop-create') { await shop; return route.fulfill({json: {ok: true, url: SHOP}}); }
      return route.fulfill({json: {}});
    });
    await page.goto('http://localhost/');
    await page.getByLabel('Message input', {exact: true}).waitFor();
    await run(page);
  } finally { await browser.close(); }
}
const button = (page) => page.getByRole('button', {name: /^New chat/});

test.skipIf(skip)('after New chat the cursor is in the message box, so paste works and the draft stays', () => withPage({}, async (page) => {
  const box = page.getByLabel('Message input', {exact: true});
  await box.click();
  await page.keyboard.type('draft ');
  await page.evaluate(() => navigator.clipboard.writeText('pasted'));
  await button(page).click();
  await page.waitForFunction(() => document.activeElement?.isContentEditable);
  await page.waitForTimeout(150);
  await page.keyboard.press('ControlOrMeta+v');
  await page.waitForTimeout(200);
  expect((await box.innerText()).trim()).toBe('draft pasted');
}), 45000);

test.skipIf(skip)('New chat in the phone drawer is 44px high and does not open the keyboard', () => withPage({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true}, async (page) => {
  await page.getByRole('button', {name: 'Open navigation'}).tap();
  await button(page).waitFor();
  expect((await button(page).boundingBox()).height).toBeGreaterThanOrEqual(44);
  await button(page).tap();
  await button(page).waitFor({state: 'hidden'});
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => document.activeElement.isContentEditable)).toBe(false);
}), 45000);

for (const scheme of ['earth', 'dark', 'light']) {
  for (const colorScheme of ['light', 'dark']) {
    test.skipIf(skip)(`the tooltip of New chat can be read: ${scheme} look on a ${colorScheme} device`, () => withPage({scheme, colorScheme}, async (page) => {
      await button(page).hover();
      const tip = page.locator('.astryx-tooltip').filter({hasText: 'Start a fresh chat', visible: true});
      await tip.waitFor();
      const look = await tip.evaluate((el) => {
        const light = (c) => { const [r, g, b] = c.match(/[\d.]+/g).map(Number); return (r + g + b) / 765; };
        const css = getComputedStyle(el);
        return {contrast: Math.abs(light(css.color) - light(css.backgroundColor)), keys: [...el.querySelectorAll('kbd')].map((k) => k.getBoundingClientRect().height)};
      });
      expect(look.contrast).toBeGreaterThan(0.6);
      expect(Math.max(...look.keys)).toBeLessThan(26);
    }), 45000);
  }
}

test.skipIf(skip)('a shop that is ready after New chat goes to the chat that asked for it', async () => {
  const ready = Promise.withResolvers();
  await withPage({shop: ready.promise}, async (page) => {
    await page.getByLabel('Message input', {exact: true}).click();
    await page.keyboard.type('make a tea shop');
    await page.keyboard.press('Enter');
    await page.getByRole('button', {name: 'Make a preview'}).click();
    await button(page).click();
    ready.resolve();
    await page.waitForFunction((url) => (localStorage.chat_history_v1 || '').includes(url), SHOP);
    const chats = await page.evaluate(() => JSON.parse(localStorage.chat_history_v1).map((c) => c.msgs.map((m) => m.content)));
    expect(chats).toEqual([['make a tea shop', 'No store yet? Make a preview first.\n\nYour shop: ' + SHOP]]);
  });
}, 45000);
