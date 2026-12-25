// Settings > AI for reviews on a phone, pressed for real: the saved AI is filled in, controls can be tapped, and the answer to Save is seen.
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { appAsset, chatPage } from '../src/app-page.js';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const skip = !existsSync(executablePath) || !existsSync(new URL('../web/dist/app.js', import.meta.url));

test.skipIf(skip)('the review AI form starts with what is saved, is 44px high and shows its answer in view', async () => {
  const browser = await chromium.launch({ executablePath });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.hostname === 'localhost') {
        if (url.pathname === '/settings') return route.fulfill({ contentType: 'text/html', body: chatPage({ login: 'ada' }) });
        if (url.pathname === '/settings/data') return route.fulfill({ json: { named: true, login: 'ada', usage: [], stored: true, saved: { ai: 'openai', model: 'gpt-test' } } });
        if (url.pathname === '/reviews/save') return route.fulfill({ status: 400, json: { error: 'that key did not work' } });
        const asset = appAsset(url.pathname);
        if (asset) return route.fulfill({ contentType: asset.headers.get('content-type'), body: Buffer.from(await asset.arrayBuffer()) });
      }
      return route.fulfill({ json: {} });
    });
    await page.goto('http://localhost/settings#ai');
    const pane = page.locator('.settings-pane');
    const save = pane.getByRole('button', { name: 'Save for reviews' });
    await save.waitFor();
    expect(await pane.locator('input:not([type=password])').inputValue()).toBe('gpt-test');
    expect(await pane.locator('.astryx-selector').innerText()).toContain('OpenAI');
    const heights = await pane.locator('.astryx-button, .astryx-selector, .astryx-text-input').evaluateAll((all) => all.map((el) => el.offsetHeight));
    expect(heights.length).toBe(5);
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(44);
    await pane.locator('input[type=password]').fill('not-a-real-key');
    await save.tap();
    const answer = pane.getByRole('alert');
    await answer.waitFor();
    await page.waitForFunction(() => {
      const a = document.querySelector('.settings-pane [role=alert]').getBoundingClientRect(), b = document.querySelector('.settings-pane').getBoundingClientRect();
      return a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
    }, null, { timeout: 3000 });
  } finally { await browser.close(); }
}, 30000);
