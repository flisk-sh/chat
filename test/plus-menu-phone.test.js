import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { appAsset, chatPage } from '../src/app-page.js';

const usage = [['pictures', 6], ['tasks', 10], ['talk', 30], ['computer', 10]].map(([key, limit]) => ({ key, limit, used: 0 }));
const executablePath = process.env.CHROMIUM_PATH || chromium.executablePath();

// The + menu opens inside the composer, so the fixed 44px height of the composer's own buttons once squashed its tiles and rows:
// the text of one tile was drawn over the next, and the rows lost their names.
test.skipIf(!existsSync(executablePath) || !existsSync(new URL('../web/dist/app.js', import.meta.url)))(
  'on a phone or a tablet nothing in the + menu is drawn outside its own button, in short and long languages',
  async () => {
    const browser = await chromium.launch({ executablePath });
    try {
      for (const [lang, width] of [['uk', 393], ['de', 320], ['en', 393], ['uk', 1024]]) {
        const context = await browser.newContext({ viewport: { width, height: 852 }, hasTouch: true, isMobile: true });
        const page = await context.newPage();
        await page.route('**/*', async (route) => {
          const url = new URL(route.request().url());
          if (url.hostname === 'localhost') {
            if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: chatPage({ login: 'ada', lang: lang === 'en' ? undefined : lang }) });
            if (url.pathname === '/settings/data') return route.fulfill({ json: { usage } });
            const asset = appAsset(url.pathname);
            if (asset) return route.fulfill({ contentType: asset.headers.get('content-type'), body: Buffer.from(await asset.arrayBuffer()) });
          }
          return route.fulfill({ json: {} });
        });
        await page.goto('http://localhost/');
        await page.locator('.astryx-chat-composer button').first().tap();
        const menu = page.locator('dialog[open],[popover]:popover-open').filter({ has: page.getByRole('progressbar') });
        await menu.getByRole('progressbar').nth(3).waitFor();
        const found = await menu.evaluate((el) => {
          const buttons = [...el.querySelectorAll('button')];
          // The first text line of a squashed row had 4px of its 24px, so a child shorter than its own text counts too.
          const bad = buttons.filter((b) => b.scrollHeight > b.clientHeight + 1 || [...b.children].some((c) => c.clientHeight > 1 && c.scrollHeight > c.clientHeight + 1));
          return { count: buttons.length, bad: bad.map((b) => b.textContent), keycaps: [...el.querySelectorAll('.astryx-kbd')].filter((k) => k.getClientRects().length).length, text: el.textContent };
        });
        expect(found.count, lang).toBeGreaterThan(10);
        expect(found.bad, lang).toEqual([]);
        if (width < 600) expect(found.keycaps, lang).toBe(0);
        if (lang === 'uk') {
          expect(found.text).toContain('ще 6');
          expect(found.text).toMatch(/плагінів \d+, готових до роботи \d+/);
          expect(found.text).not.toMatch(/ left|plugins/);
        }
        await context.close();
      }
    } finally { await browser.close(); }
  },
  90000,
);
