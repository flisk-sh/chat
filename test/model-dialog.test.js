import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { appAsset, chatPage } from '../src/app-page.js';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const LONG = 'OpenAI with a very long model name (free)';
const MODELS = [
  { id: 'free', name: 'The free AI', provider: 'flisk', providerName: 'Flisk', description: 'Free', price: 'free', free: true, key: '', model: 'free' },
  { id: 'one', name: 'Claude One', provider: 'anthropic', providerName: 'Anthropic', description: 'Fast', price: '$$', free: false, key: 'anthropic', model: 'one' },
  { id: 'two', name: 'Claude Two', provider: 'anthropic', providerName: 'Anthropic', description: 'Strong', price: '$$$', free: false, key: 'anthropic', model: 'two' },
  { id: 'openai', name: LONG, provider: 'openai', providerName: 'OpenAI', description: 'Any OpenAI model', price: '$$', free: false, key: 'openai', model: '' },
];

// The dialog behind "AI model" in the + menu, used on a small phone. The key is made up and nothing leaves this machine.
test.skipIf(!existsSync(executablePath) || !existsSync(new URL('../web/dist/app.js', import.meta.url)))(
  'Choose the AI on a phone: an error is in sight, a pasted key stays, a long name covers nothing, the model name can be changed, buttons fit a finger',
  async () => {
    const browser = await chromium.launch({ executablePath });
    try {
      const context = await browser.newContext({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true });
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      await page.route('**/*', async (route) => {
        const url = new URL(route.request().url());
        if (url.hostname === 'localhost') {
          if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: chatPage({ login: 'ada', models: MODELS }) });
          const asset = appAsset(url.pathname);
          if (asset) return route.fulfill({ contentType: asset.headers.get('content-type'), body: Buffer.from(await asset.arrayBuffer()) });
        }
        return route.fulfill({ json: {} });
      });
      await page.goto('http://localhost/');
      const dialog = page.locator('dialog[open]').filter({ has: page.getByRole('listbox', { name: 'Models' }) });
      const openDialog = async () => {
        await page.locator('.astryx-chat-composer button').first().tap();
        await page.getByRole('button', { name: 'AI model', exact: true }).tap();
        await page.getByRole('button', { name: 'Choose another model' }).tap();
        await dialog.waitFor();
      };
      const button = (name) => dialog.getByRole('button', { name, exact: true });
      const key = dialog.getByPlaceholder('Paste your API key');

      await openDialog();
      await dialog.getByRole('option', { name: /Claude One/ }).tap();
      const low = await dialog.locator('button, a').evaluateAll((all) => all.filter((b) => b.getBoundingClientRect().height < 44).map((b) => b.textContent));
      expect(low).toEqual([]);

      // Without a key the press says why, where the person can see it.
      await button('Save and use').tap();
      const error = dialog.getByText('Paste your API key first.').last();
      await error.waitFor();
      await page.waitForTimeout(300);
      const [message, footer] = [await error.boundingBox(), await button('Save and use').boundingBox()];
      expect(message.y + message.height).toBeLessThan(footer.y);

      // Another model of the same company keeps the key that was just pasted, another company does not get it.
      await key.fill('sk-ant-made-up');
      await dialog.getByRole('option', { name: /Claude Two/ }).tap();
      expect(await key.inputValue()).toBe('sk-ant-made-up');
      await dialog.getByRole('option', { name: /OpenAI/ }).tap();
      await page.waitForFunction((el) => el.value === '', await key.elementHandle());

      // A model name that was typed can be changed when the dialog opens again.
      await button('gpt-4o').tap();
      await key.fill('sk-made-up');
      await button('Save and use').tap();
      await dialog.waitFor({ state: 'detached' });
      await openDialog();
      expect(await dialog.getByLabel('Model name').inputValue()).toBe('gpt-4o');

      // A long name in the row under the message covers neither + nor Send.
      await button('Cancel').tap();
      await dialog.waitFor({ state: 'detached' });
      const chip = page.locator('.astryx-chat-composer').getByRole('button', { name: LONG, exact: true });
      const [name, plus, send] = await Promise.all([chip, page.locator('.astryx-chat-composer button').first(), page.getByRole('button', { name: 'Send', exact: true })].map((b) => b.boundingBox()));
      expect(name.x).toBeGreaterThanOrEqual(plus.x + plus.width);
      expect(name.x + name.width).toBeLessThanOrEqual(send.x);
      await openDialog();

      // The Remove button goes away with the key, so the focus moves to the key box.
      await button('Remove my key').tap();
      await button('Remove my key').waitFor({ state: 'detached' });
      expect(await key.evaluate((el) => el === document.activeElement)).toBe(true);
    } finally {
      await browser.close();
    }
  }, 60_000);
