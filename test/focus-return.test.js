// What closes or goes away with the focus in it gives the focus to a useful place, never to the top of the page. On the built page, by keyboard.
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { appAsset, chatPage } from '../src/app-page.js';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const lines = (...events) => events.map((x) => JSON.stringify(x)).join('\n') + '\n';

test.skipIf(!existsSync(executablePath) || !existsSync(new URL('../web/dist/app.js', import.meta.url)))(
  'the focus goes on from a closed dialog, a closed Studio, a deleted key, a made shop and an opened chat',
  async () => {
    const browser = await chromium.launch({ executablePath });
    try {
      const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
      page.setDefaultTimeout(10000);
      let saved = { ai: 'openai', model: 'gpt-test' };
      await page.route('**/*', async (route) => {
        const url = new URL(route.request().url());
        if (url.hostname === 'studio.flisk.si') return route.fulfill({ contentType: 'text/html', body: 'Studio' });
        if (url.hostname !== 'localhost') return route.fulfill({ json: {} });
        if (['/', '/settings'].includes(url.pathname)) return route.fulfill({ contentType: 'text/html', body: chatPage({ login: 'ada' }) });
        if (url.pathname === '/settings/data') return route.fulfill({ json: { login: 'ada', named: true, stored: true, saved, usage: [], limit: 5 } });
        if (url.pathname === '/reviews/delete') { saved = null; return route.fulfill({ json: { flash: 'deleted' } }); }
        if (url.pathname === '/api/shop-create') return route.fulfill({ json: { ok: true, url: 'http://localhost/shop/1234567890abcdef', source: 'preview' } });
        if (url.pathname === '/api/run') return route.fulfill({ contentType: 'application/x-ndjson', body: lines({ type: 'shopask', spec: { name: 'Tea shop' } }, { type: 'answer', text: 'Which one?' }, { type: 'done', ms: 5 }) });
        const asset = appAsset(url.pathname);
        return asset ? route.fulfill({ contentType: asset.headers.get('content-type'), body: Buffer.from(await asset.arrayBuffer()) }) : route.fulfill({ json: {} });
      });
      await page.goto('http://localhost/');
      const box = page.getByLabel('Message input', { exact: true });
      await box.waitFor();
      const focused = async (target) => {
        let at = false;
        for (let i = 0; i < 60 && !at; i++) { at = await target.evaluate((e) => e === document.activeElement); if (!at) await page.waitForTimeout(50); }
        expect(at ? 'here' : await page.evaluate(() => document.activeElement.tagName + ' ' + document.activeElement.innerText.slice(0, 60))).toBe('here');
      };
      const press = async (target) => { await target.focus(); await page.keyboard.press('Enter'); };
      const plugin = async (word) => {
        await page.keyboard.press('Control+Shift+X');
        await page.getByLabel('Search plugins').fill(word);
        await press(page.locator('dialog[open] .plug-row').first());
      };
      const say = async (text) => { await box.fill(text); await page.keyboard.press('Enter'); };

      for (const [word, title, first] of [['favicon', 'Favicon and app icon set', 'Choose image'], ['heic', 'Convert HEIC to JPEG', 'Choose HEIC files'], ['sign', 'Sign a PDF', 'Choose PDF']]) {
        for (const how of ['Escape', 'Close']) {
          await plugin(word);
          const dialog = page.locator('dialog[open]').filter({ hasText: title });
          await dialog.waitFor();
          if (first) await focused(dialog.getByRole('button', { name: first }));
          if (how === 'Escape') await page.keyboard.press('Escape');
          else await press(dialog.getByRole('button', { name: 'Close', exact: true }));
          await dialog.waitFor({ state: 'hidden' });
          await focused(box);
        }
      }

      await plugin('crop');
      await press(page.getByRole('button', { name: 'Close Studio' }));
      await focused(box);
      // The focus is on another control: closing Studio leaves it there.
      await plugin('crop');
      await page.getByRole('button', { name: 'Close Studio' }).waitFor();
      const other = page.getByRole('button', { name: /^More: model/ });
      await other.focus();
      await page.keyboard.press('Escape');
      await page.locator('.page-panel').waitFor({ state: 'detached' });
      await page.waitForTimeout(100);
      await focused(other);

      await say('make a tea shop');
      await press(page.getByRole('button', { name: 'Make a preview' }));
      await focused(page.locator('.live-card').getByRole('link', { name: 'Open', exact: true }));

      await say('search my chats for tea');
      await press(page.getByRole('button', { name: /^Open: / }).first());
      await focused(box);

      await page.goto('http://localhost/settings#ai');
      await press(page.getByRole('button', { name: 'Delete my saved key' }));
      await focused(page.locator('.settings-reviews [tabindex="-1"]').filter({ hasText: 'Deleted.' }));
    } finally { await browser.close(); }
  },
  60000,
);
