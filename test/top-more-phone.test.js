import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { appAsset, chatPage } from '../src/app-page.js';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();

// The ⋯ button of the phone's top bar. The blue line of Explain mode once lay over the whole bar, so a finger could not reach
// "Leave explain mode" and only a reload helped. The row of the look stayed English in every other language.
test.skipIf(!existsSync(executablePath) || !existsSync(new URL('../web/dist/app.js', import.meta.url)))(
  'on a phone the top bar can be pressed in Explain mode, so a finger can leave it, and the look is in the page language',
  async () => {
    const browser = await chromium.launch({ executablePath });
    try {
      for (const [lang, width, look, leave] of [
        ['en', 390, 'Look: EarthTap to switch to Light', 'Leave explain mode'],
        ['de', 320, 'Aussehen: ErdeTippen, um zu wechseln zu Hell', 'Erklärmodus verlassen'],
        ['hi', 390, 'रूप: पृथ्वीबदलने के लिए टैप करें: हल्का', 'समझाने का मोड छोड़ें'],
        ['ja', 390, '見た目: 地球タップで切り替え: ライト', null],
      ]) {
        const context = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: true, isMobile: true });
        const page = await context.newPage();
        await page.route('**/*', async (route) => {
          const url = new URL(route.request().url());
          if (url.hostname === 'localhost') {
            if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: chatPage({ login: 'ada', lang: lang === 'en' ? undefined : lang }) });
            const asset = appAsset(url.pathname);
            if (asset) return route.fulfill({ contentType: asset.headers.get('content-type'), body: Buffer.from(await asset.arrayBuffer()) });
          }
          return route.fulfill({ json: {} });
        });
        await page.goto('http://localhost/');
        const more = page.locator('.chat-head-end button[aria-haspopup]').last();
        const rows = page.locator('dialog[open] button');
        await more.tap({ timeout: 5000 });
        await rows.nth(2).waitFor();
        await expect(rows.nth(1).textContent(), lang).resolves.toBe(look);
        await rows.nth(0).tap();
        await page.locator('.caption').waitFor();
        await rows.first().waitFor({ state: 'hidden' });
        await more.tap({ timeout: 5000 });
        if (leave) await expect(rows.nth(0).textContent(), lang).resolves.toContain(leave);
        await rows.nth(0).tap();
        await page.locator('.caption').waitFor({ state: 'detached', timeout: 5000 });
        await context.close();
      }
    } finally { await browser.close(); }
  },
  90000,
);
