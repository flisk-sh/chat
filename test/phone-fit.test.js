// On a small phone nothing is cut or covered: Settings ends inside its dialog, a toast leaves the message box free, the badge
// of a shop card shows its word, the left menu has 44px targets, and long German labels wrap.
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { appAsset, chatPage } from '../src/app-page.js';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const skip = !existsSync(executablePath) || !existsSync(new URL('../web/dist/app.js', import.meta.url));

const MODELS = [{ id: 'free', name: 'The free AI', provider: 'flisk', free: true, description: 'Free model for everyday tasks and small websites' }];

async function withPage(path, viewport, run) {
  const browser = await chromium.launch({ executablePath });
  try {
    const context = await browser.newContext({ viewport, hasTouch: true, isMobile: true, permissions: ['clipboard-read', 'clipboard-write'] });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const events = [{ type: 'output', published: 'http://localhost/shop/0123456789abcdef' }, { type: 'answer', text: 'Ready.' }, { type: 'done', ms: 5 }];
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.hostname === 'localhost') {
        if (url.pathname === '/api/run') return route.fulfill({ contentType: 'application/x-ndjson', body: events.map((e) => JSON.stringify(e) + '\n').join('') });
        if (url.pathname === '/settings/data') return route.fulfill({ json: { named: true, login: 'ada', canDelete: true, usage: [{ kind: 'computer', used: 0, limit: 5 }] } });
        const asset = appAsset(url.pathname);
        if (asset) return route.fulfill({ contentType: asset.headers.get('content-type'), body: Buffer.from(await asset.arrayBuffer()) });
        if (['/', '/de/', '/settings'].includes(url.pathname)) return route.fulfill({ contentType: 'text/html', body: chatPage({ login: 'ada', models: MODELS, lang: url.pathname === '/de/' ? 'de' : undefined }) });
      }
      return route.fulfill({ json: {} });
    });
    await page.goto('http://localhost' + path);
    await run(page);
  } finally { await browser.close(); }
}

for (const viewport of [{ width: 390, height: 844 }, { width: 375, height: 667 }, { width: 320, height: 568 }, { width: 844, height: 390 }]) {
  test.skipIf(skip)(`Settings ends inside its dialog at ${viewport.width}x${viewport.height}`, () => withPage('/settings', viewport, async (page) => {
    await page.locator('#settings-pane-title').waitFor();
    await page.waitForTimeout(600); // the dialog opens with a scale
    const [pane, dialog] = await page.evaluate(() => ['.settings-pane', 'dialog[open]'].map((s) => document.querySelector(s).getBoundingClientRect().bottom));
    expect(pane).toBeLessThanOrEqual(dialog);
  }), 30000);
}

test.skipIf(skip)('a toast leaves the message box free, and the shop badge shows its word', () => withPage('/', { width: 320, height: 568 }, async (page) => {
  const box = page.locator('.astryx-chat-composer [contenteditable]').first();
  await box.fill('make a shop');
  await page.locator('.astryx-chat-composer button').last().tap();
  const badge = page.locator('.live-card .astryx-badge');
  await badge.waitFor();
  expect(await badge.evaluate((el) => [el, ...el.querySelectorAll('*')].every((e) => e.scrollWidth <= e.clientWidth + 1 || getComputedStyle(e).display === 'inline'))).toBe(true);
  await page.locator('.live-card').getByRole('button', { name: 'Copy link' }).tap();
  const toast = page.locator('[data-toast-id]');
  await toast.waitFor();
  const [t, c] = [await toast.boundingBox(), await page.locator('.astryx-chat-composer').boundingBox()];
  expect(t.y).toBeGreaterThanOrEqual(44);
  expect(t.y + t.height).toBeLessThanOrEqual(c.y);
}), 30000);

test.skipIf(skip)('the left menu has 44px targets', () => withPage('/', { width: 390, height: 844 }, async (page) => {
  await page.locator('.chat-head button').first().tap();
  await page.getByRole('button', { name: 'Close navigation' }).waitFor();
  const small = await page.locator('.astryx-mobile-nav-drawer :is(button,a)').evaluateAll((els) => els.filter((e) => e.checkVisibility() && Math.min(e.offsetWidth, e.offsetHeight) < 44).map((e) => e.textContent || e.ariaLabel));
  expect(small).toEqual([]);
}), 30000);

test.skipIf(skip)('a model description in German wraps at 320px', () => withPage('/de/', { width: 320, height: 568 }, async (page) => {
  await page.locator('.astryx-chat-composer button').first().tap();
  await page.locator('dialog[open]').getByText('KI-Modell', { exact: true }).first().tap();
  await page.locator('.connect-dialog').waitFor();
  await page.waitForTimeout(600); // the dialog opens with a scale
  expect(await page.locator('.connect-dialog').evaluate((el) => [el, ...el.querySelectorAll('*')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => e.textContent))).toEqual([]);
  await page.getByRole('button', { name: 'Anderes Modell wählen' }).tap();
  await page.locator('.model-dialog [role=option]').first().waitFor();
  const cut = await page.locator('.model-dialog [role=option] *').evaluateAll((els) => els.filter((e) => getComputedStyle(e).overflowX === 'hidden' && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
  expect(cut).toEqual([]);
}), 30000);

test.skipIf(skip)('on a low phone the list of models is in sight when the AI dialog opens', () => withPage('/', { width: 320, height: 568 }, async (page) => {
  await page.locator('.astryx-chat-composer').waitFor();
  await page.evaluate(() => window.dispatchEvent(new Event('flisk:model')));
  await page.getByRole('button', { name: 'Choose another model' }).tap();
  const list = page.getByRole('listbox', { name: 'Models' });
  await list.waitFor();
  await page.waitForTimeout(600); // the dialog opens with a scale
  const seen = await list.evaluate((el) => { const a = el.getBoundingClientRect(), b = el.parentElement.getBoundingClientRect(); return Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); });
  expect(seen).toBeGreaterThanOrEqual(44);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
}), 30000);
