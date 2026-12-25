// A tap on a slow phone is a tap, not a press-and-hold. Seen in real Safari on an iPhone simulator: the 600 ms timer ran before the
// delayed pointerup was handled, so the "+" button opened its explanation card and not its menu. The events carry their own times.
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const executablePath = process.env.CHROMIUM_PATH || chromium.executablePath();
const asset = (name) => fileURLToPath(new URL('../web/dist/' + name, import.meta.url));
const skip = !existsSync(executablePath) || !existsSync(asset('app.js'));

async function withPage(run) {
  const browser = await chromium.launch({ executablePath, args: ['--disable-features=MacAppCodeSignClone'] });
  try {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    await page.route('**/*', (route) => {
      const path = new URL(route.request().url()).pathname;
      if (['/', '/app.js', '/app.css'].includes(path)) return route.fulfill({ path: asset(path === '/' ? 'index.html' : path.slice(1)) });
      return route.fulfill({ json: {} });
    });
    await page.goto('http://localhost/');
    await page.getByLabel('Message input', { exact: true }).waitFor();
    const button = page.locator('button[aria-label="More: model, computers, voice, attach"]');
    const box = await button.boundingBox();
    const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const cdp = await context.newCDPSession(page);
    // One finger. `lasted` is how long it was down by the clock of its own events; the page may be much slower than that.
    const finger = async (lasted) => {
      const start = Date.now() / 1000;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at], timestamp: start });
      // The page is slow: the 600 ms timer runs before it handles the touchEnd that happened `lasted` ms after the touch.
      await page.getByRole('dialog', { name: 'The + menu' }).waitFor();
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: start + lasted / 1000 });
    };
    await run({ page, button, finger });
  } finally { await browser.close(); }
}

test.skipIf(skip)('a finger lifted at 150 ms opens the menu, though the page handles the lift after the 600 ms timer', () => withPage(async ({ page, button, finger }) => {
  await finger(150);
  await page.getByRole('dialog', { name: 'The + menu' }).waitFor({ state: 'detached' });
  await page.waitForFunction(() => document.querySelector('button[aria-label="More: model, computers, voice, attach"]').getAttribute('aria-expanded') === 'true');
}), 30000);

test.skipIf(skip)('a finger that stays down for 700 ms still opens the card and keeps it, with no menu', () => withPage(async ({ page, button, finger }) => {
  await finger(700);
  await page.waitForTimeout(300);
  expect(await page.getByRole('dialog', { name: 'The + menu' }).count()).toBe(1);
  expect(await button.getAttribute('aria-expanded')).toBe('false');
}), 30000);
