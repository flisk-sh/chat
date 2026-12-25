// The preview panel of a published page, on the built page: finger-size buttons at the far edge, focus back on Preview, Escape for the top layer only.
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const asset = (name) => fileURLToPath(new URL('../web/dist/' + name, import.meta.url));
const skip = !existsSync(executablePath) || !existsSync(asset('app.js'));

test.skipIf(skip)('the page preview has 44px buttons on a phone, gives the focus back, and leaves Escape to an open menu', async () => {
  const browser = await chromium.launch({executablePath});
  try {
    for (const phone of [true, false]) {
      const context = await browser.newContext({viewport: phone ? {width: 390, height: 844} : {width: 1280, height: 800}, hasTouch: phone, isMobile: phone});
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      await page.addInitScript(() => { window.__BOOT__ = {login: 'guest', anon: true}; });
      await page.route('**/*', (route) => {
        const path = new URL(route.request().url()).pathname;
        if (['/', '/app.js', '/app.css'].includes(path)) return route.fulfill({path: asset(path === '/' ? 'index.html' : path.slice(1))});
        if (path === '/api/run') return route.fulfill({contentType: 'application/x-ndjson', body: [{type: 'output', published: 'http://localhost/s/aaaaaaaaaaaa'}, {type: 'answer', text: 'Done.'}, {type: 'done', ms: 5}].map((x) => JSON.stringify(x)).join('\n') + '\n'});
        if (path.startsWith('/s/')) return route.fulfill({contentType: 'text/html', body: '<h1>Page</h1>'});
        return route.fulfill({json: {}});
      });
      await page.goto('http://localhost/');
      const box = page.getByLabel('Message input', {exact: true});
      await box.fill('Make a page');
      await page.getByRole('button', {name: 'Send', exact: true}).click();
      const preview = page.getByRole('button', {name: /^Preview( open)?$/});
      const panel = page.locator('.page-panel');
      const focused = () => preview.evaluate((e) => e === document.activeElement);

      await preview.click();
      const close = panel.getByRole('button', {name: 'Close preview'});
      const edge = await panel.boundingBox();
      const last = await close.boundingBox();
      expect(edge.x + edge.width - last.x - last.width).toBeLessThan(24);
      if (phone) {
        for (const b of await panel.locator('.page-panel-bar button, .page-panel-bar a').all()) {
          const r = await b.boundingBox();
          expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(44);
        }
        expect(await panel.evaluate((e) => e.contains(document.activeElement))).toBe(true);
      }
      await close.click();
      await panel.waitFor({state: 'detached'});
      expect(await focused()).toBe(true);

      if (!phone) {
        await preview.click();
        await box.click();
        await page.keyboard.type('/');
        await page.getByText('/fast').first().waitFor();
        await page.keyboard.press('Escape');
        await page.getByText('/fast').first().waitFor({state: 'hidden'});
        expect(await panel.count()).toBe(1);
        await page.getByRole('button', {name: /^More: model/}).click();
        await page.locator('[popover]:popover-open').first().waitFor();
        await page.waitForTimeout(600); // the button's own tooltip must not count as the top layer
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.querySelector('[popover]:popover-open:not([role="tooltip"])'));
        expect(await panel.count()).toBe(1);
        await page.keyboard.press('Escape');
        await panel.waitFor({state: 'detached'});
      }
      await context.close();
    }
  } finally { await browser.close(); }
}, 60000);
