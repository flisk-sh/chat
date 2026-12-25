// Settings, the GitHub reviews, Usage and Computers sections, pressed for real on a phone.
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { appAsset, chatPage } from '../src/app-page.js';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const skip = !existsSync(executablePath) || !existsSync(new URL('../web/dist/app.js', import.meta.url));

test.skipIf(skip)('Settings: 44px buttons, Copied stays its full time, and slow or failed settings hide nothing that needs no data', async () => {
  const browser = await chromium.launch({ executablePath });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await context.addInitScript(() => { navigator.clipboard.writeText = async () => {}; });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    let answer;
    const settings = new Promise((resolve) => { answer = resolve; });
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.hostname === 'localhost') {
        if (url.pathname === '/settings') return route.fulfill({ contentType: 'text/html', body: chatPage({ login: 'ada' }) });
        if (url.pathname === '/settings/data') { await settings; return route.fulfill({ status: 500, body: '' }); }
        const asset = appAsset(url.pathname);
        if (asset) return route.fulfill({ contentType: asset.headers.get('content-type'), body: Buffer.from(await asset.arrayBuffer()) });
      }
      return route.fulfill({ json: {} });
    });
    await page.goto('http://localhost/settings#usage');
    const pane = page.locator('.settings-pane');
    const tab = (name) => page.locator('.settings-nav button', { hasText: name }).tap();
    const heights = () => pane.locator('button, a').evaluateAll((all) => all.map((el) => el.offsetHeight));

    // Still loading: no claim that usage is down.
    await pane.waitFor();
    expect(await pane.innerText()).toContain('Loading');
    expect(await pane.innerText()).not.toContain('not available');

    answer();
    await pane.getByRole('button', { name: 'Try again' }).waitFor();
    expect(Math.min(...await heights())).toBeGreaterThanOrEqual(44);

    await tab('Computers');
    await pane.getByRole('link', { name: 'Open Fleet' }).waitFor();
    expect(Math.min(...await heights())).toBeGreaterThanOrEqual(44);

    await tab('GitHub reviews');
    await pane.getByRole('link', { name: 'Install the GitHub App' }).waitFor();
    expect(Math.min(...await heights())).toBeGreaterThanOrEqual(44);
    // "@" stays in front of the command on a right-to-left page.
    expect(await pane.locator('code').first().getAttribute('dir')).toBe('ltr');

    // The timer of the first press must not end the "Copied" of the second one.
    const copy = pane.getByRole('button', { name: /^(Copy|Copied)$/ });
    await copy.nth(0).tap();
    await page.waitForTimeout(1000);
    await copy.nth(1).tap();
    await page.waitForTimeout(800);
    expect(await copy.nth(1).innerText()).toBe('Copied');
  } finally { await browser.close(); }
}, 30000);
