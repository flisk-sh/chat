// The dialog behind "Connectors" in the + menu, pressed in a real browser with the server's replies mocked.
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { appAsset, chatPage } from '../src/app-page.js';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const account = { login: 'ada', named: true, stored: true, github: true, linear: true, linearOauth: false, usage: [] };

test.skipIf(!existsSync(executablePath) || !existsSync(new URL('../web/dist/app.js', import.meta.url)))(
  'the Connectors dialog can be closed on a phone, leads to the Linear key, and says when the server fails',
  async () => {
    const browser = await chromium.launch({ executablePath });
    try {
      const context = await browser.newContext({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true });
      const page = await context.newPage();
      let data = { json: { ...account, linear: false } };
      await page.route('**/*', async (route) => {
        const url = new URL(route.request().url());
        if (url.hostname === 'localhost') {
          if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: chatPage({ login: 'ada' }) });
          if (url.pathname === '/settings/data') return route.fulfill(data);
          if (url.pathname === '/api/connector-key') return route.fulfill({ status: 500, json: { error: 'boom' } });
          const asset = appAsset(url.pathname);
          if (asset) return route.fulfill({ contentType: asset.headers.get('content-type'), body: Buffer.from(await asset.arrayBuffer()) });
        }
        return route.fulfill({ json: {} });
      });
      await page.goto('http://localhost/');
      const dialog = page.locator('dialog[open]').filter({ has: page.getByLabel('Search plugins') });
      const open = async () => {
        await page.locator('.astryx-chat-composer button').first().tap();
        await page.getByText('GitHub, Linear, web search, maps and more').tap();
        await dialog.waitFor();
      };

      await open();
      const connect = dialog.getByRole('link', { name: 'Connect Linear' });
      await connect.waitFor();
      expect(await connect.getAttribute('href')).toBe('/settings?section=connectors');
      expect(await connect.evaluate((el) => el.offsetHeight)).toBeGreaterThanOrEqual(44); // not boundingBox: the dialog opens with a scale
      // "Linear" stays on one line at 320px.
      expect((await dialog.getByText('Linear', { exact: true }).boundingBox()).height).toBeLessThan(30);
      expect(await page.getByRole('dialog', { name: 'Plugins' }).count()).toBe(1);
      await page.waitForFunction(() => document.activeElement?.tagName === 'INPUT');
      await dialog.getByRole('button', { name: 'Close', exact: true }).tap();
      await dialog.waitFor({ state: 'hidden' });

      // An error reply is not a signed-out person: no Connect that asks for a sign-in, but a way to try again.
      data = { status: 500, json: { error: 'boom' } };
      await open();
      await dialog.getByText('Could not load your settings.').waitFor();
      expect(await dialog.getByRole('link').count()).toBe(0);
      data = { json: account };
      await dialog.getByRole('button', { name: 'Try again' }).tap();

      await dialog.getByRole('button', { name: 'Disconnect Linear' }).tap();
      await dialog.getByText('That did not work. Try again in a minute.').waitFor();
      expect(await dialog.getByRole('button', { name: 'Disconnect Linear' }).count()).toBe(1);
      await dialog.getByRole('button', { name: 'Close', exact: true }).tap();
      await dialog.waitFor({ state: 'hidden' });

      // The shortcut for Plugins shows all of them, not the tab that Connectors left behind.
      await page.keyboard.press('Control+Shift+X');
      await dialog.waitFor();
      expect(await dialog.getByRole('radio', { checked: true }).innerText()).toBe('All');
    } finally { await browser.close(); }
  },
  60000,
);
