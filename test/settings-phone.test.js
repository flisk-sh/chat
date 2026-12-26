// Settings on a phone, pressed for real: each section starts at its title, its text can be read, and closing gives the focus back.
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { appAsset, chatPage } from '../src/app-page.js';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const skip = !existsSync(executablePath) || !existsSync(new URL('../web/dist/app.js', import.meta.url));

async function withPage(path, viewport, run) {
  const browser = await chromium.launch({ executablePath });
  try {
    const context = await browser.newContext({ viewport, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.hostname === 'localhost') {
        if (['/', '/settings'].includes(url.pathname)) return route.fulfill({ contentType: 'text/html', body: chatPage({ login: 'ada' }) });
        if (url.pathname === '/settings/data') return route.fulfill({ json: { named: true, login: 'ada', canDelete: true, usage: [] } });
        const asset = appAsset(url.pathname);
        if (asset) return route.fulfill({ contentType: asset.headers.get('content-type'), body: Buffer.from(await asset.arrayBuffer()) });
      }
      return route.fulfill({ json: {} });
    });
    await page.goto('http://localhost' + path);
    await run(page);
  } finally { await browser.close(); }
}
const inside = (page, inner, outer) => page.waitForFunction(([i, o]) => {
  const a = document.querySelector(i)?.getBoundingClientRect(), b = document.querySelector(o)?.getBoundingClientRect();
  return a && b && a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
}, [inner, outer], { timeout: 5000 });

test.skipIf(skip)('a section starts at its title, its tab is in view and its text is not cut', () => withPage('/settings#github', { width: 390, height: 844 }, async (page) => {
  await inside(page, '.settings-nav [aria-current]', '.settings-nav');
  await page.locator('.settings-pane').evaluate((el) => { el.scrollTop = 400; });
  await page.locator('.settings-nav button', { hasText: 'Connectors' }).tap();
  await page.locator('#settings-pane-title', { hasText: 'Connectors' }).waitFor();
  await inside(page, '#settings-pane-title', '.settings-pane');
  await page.locator('.settings-nav button', { hasText: 'Computers' }).tap();
  const text = page.getByText('This opens in Fleet, in a new tab.');
  await text.waitFor();
  expect(await text.evaluate((el) => [el, el.parentElement].some((e) => getComputedStyle(e).textOverflow === 'ellipsis'))).toBe(false);
}), 30000);

test.skipIf(skip)('on a phone held sideways the title and the 44px close button stay in the dialog', () => withPage('/settings#computers', { width: 844, height: 390 }, async (page) => {
  await page.locator('#settings-pane-title', { hasText: 'Computers' }).waitFor();
  await inside(page, '#settings-title', 'dialog[open]');
  // offsetWidth, not boundingBox: the dialog opens with a scale.
  expect(await page.getByRole('button', { name: 'Close settings' }).evaluate((el) => Math.min(el.offsetWidth, el.offsetHeight))).toBeGreaterThanOrEqual(44);
}), 30000);

test.skipIf(skip)('closing Settings opened from the More sheet puts the focus on More', () => withPage('/', { width: 390, height: 844 }, async (page) => {
  const more = page.getByRole('button', { name: 'More: explain, look, AI model' });
  await more.tap();
  await page.getByText('Settings and usage', { exact: true }).tap();
  await page.getByRole('button', { name: 'Close settings' }).tap();
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'More: explain, look, AI model', null, { timeout: 5000 });
}), 30000);

test.skipIf(skip)('Profile: 44px controls, Delete asks once, Explain mode closes Settings, and the AI dialog gives the focus back', async () => {
  await withPage('/settings', { width: 390, height: 844 }, async (page) => {
    const settings = page.locator('dialog[open]:has(.settings-dialog)');
    const del = settings.getByRole('button', { name: 'Delete my data' });
    await del.waitFor();
    const heights = await page.locator('.srow-ctl :is(a,button,input[role=switch])').evaluateAll((els) => els.map((el) => el.offsetHeight));
    expect(heights.length).toBe(5);
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(44);

    let posts = 0, answer;
    const held = new Promise((resolve) => { answer = resolve; });
    await page.route('**/account/delete', async (route) => { posts++; await held; await route.fulfill({ status: 500, json: {} }); });
    page.on('dialog', (d) => d.accept());
    await del.tap();
    await page.waitForFunction(() => document.querySelector('.srow-ctl button[aria-busy=true]'), null, { timeout: 5000 });
    await del.tap({ force: true });
    answer();
    await page.waitForFunction(() => !document.querySelector('.srow-ctl button[aria-busy=true]'), null, { timeout: 5000 });
    expect(posts).toBe(1);

    await settings.getByRole('switch', { name: 'Explain mode' }).tap();
    await settings.waitFor({ state: 'hidden' });
    await page.getByText('Nothing will run.').waitFor();
  });
  for (const [width, label] of [[390, 'More: explain, look, AI model'], [1280, 'Settings and usage']]) {
    await withPage('/settings', { width, height: 844 }, async (page) => {
      await page.getByRole('button', { name: 'Connect your AI' }).tap();
      await page.locator('.connect-dialog').waitFor();
      await page.keyboard.press('Escape');
      await page.waitForFunction((l) => document.activeElement?.getAttribute('aria-label') === l, label, { timeout: 5000 });
    });
  }
}, 60000);
test.skipIf(skip)('Connectors: the answer to Disconnect GitHub is in view, and its buttons are 44px high', () => withPage('/settings#connectors', { width: 390, height: 844 }, async (page) => {
  let github = true;
  await page.route('**/settings/data', (route) => route.fulfill({ json: { named: true, login: 'ada', usage: [], stored: true, github, linear: true } }));
  await page.route('**/api/connector-key', (route) => { github = false; return route.fulfill({ json: { ok: true } }); });
  await page.reload();
  const off = page.getByRole('button', { name: 'Disconnect GitHub' });
  await off.waitFor();
  expect(await page.locator('.settings-pane button').evaluateAll((all) => all.map((el) => el.offsetHeight >= 44))).toEqual([true, true]);
  await off.tap();
  await page.getByText('GitHub disconnected.').waitFor();
  await page.getByRole('link', { name: 'Connect GitHub' }).waitFor();
  await inside(page, '.settings-pane [role=status]:not(:empty)', '.settings-pane');
}), 30000);
