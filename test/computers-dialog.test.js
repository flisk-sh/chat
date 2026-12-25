import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { appAsset, chatPage } from '../src/app-page.js';
import { handle } from '../src/index.js';
import { newAnonLogin } from '../src/session.js';
import { makeSession } from './sessions.js';
import { FLEET_KEY } from './fleet-key.js';

const ORIGIN = 'https://chat.test';
const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();

test('a guest who connects a computer is told to sign in, and the key is not sent to fleet', async () => {
  const env = { PUBLIC_ORIGIN: ORIGIN, SESSION_SECRET: 's', FLEET_URL: 'https://fleet.test', ...FLEET_KEY };
  const calls = [];
  const fetchImpl = async (url) => { calls.push(String(url)); return Response.json({}); };
  for (const cookie of ['', (await makeSession(env, newAnonLogin())).split(';')[0]]) {
    const res = await handle(new Request(`${ORIGIN}/api/connect`, { method: 'POST', headers: { cookie, origin: ORIGIN, 'content-type': 'application/json' }, body: JSON.stringify({ provider: 'daytona', key: 'my-daytona-key-1' }) }), env, { fetchImpl });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'sign in with GitHub first' }); // this line is translated in every language
  }
  expect(calls).toEqual([]);
});

test.skipIf(!existsSync(executablePath) || !existsSync(new URL('../web/dist/app.js', import.meta.url)))(
  'Computers on a phone: a key pasted while another computer connects is kept, buttons are 44px, no label is cut, the dialog has a name',
  async () => {
    const browser = await chromium.launch({ executablePath });
    try {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      const page = await context.newPage();
      let answer;
      const asked = new Promise((resolve) => { answer = resolve; });
      await page.route('**/*', async (route) => {
        const url = new URL(route.request().url());
        if (url.hostname === 'localhost') {
          if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: chatPage({ login: 'ada' }) });
          if (url.pathname === '/api/connect') { await asked; return route.fulfill({ json: { ok: true } }); }
          const asset = appAsset(url.pathname);
          if (asset) return route.fulfill({ contentType: asset.headers.get('content-type'), body: Buffer.from(await asset.arrayBuffer()) });
        }
        return route.fulfill({ json: {} });
      });
      await page.goto('http://localhost/');
      await page.locator('.astryx-chat-composer button').first().tap();
      await page.getByRole('button', { name: 'Computers', exact: true }).tap();
      const dialog = page.getByRole('dialog', { name: 'Where your app runs' });
      await dialog.waitFor({ timeout: 5000 });
      const small = await dialog.locator('button,a').evaluateAll((all) => all.filter((b) => b.offsetHeight < 44).map((b) => b.textContent));
      expect(small).toEqual([]);

      await dialog.getByLabel('Daytona key').fill('my-daytona-key-1');
      await dialog.getByRole('button', { name: 'Connect', exact: true }).first().tap();
      await dialog.getByRole('button', { name: 'Connecting…' }).waitFor();
      await dialog.getByLabel('E2B key').fill('my-e2b-key-1');
      answer();
      await dialog.getByRole('button', { name: 'Run only on Daytona' }).waitFor();
      expect(await dialog.getByLabel('E2B key').inputValue()).toBe('my-e2b-key-1');
      const cut = await dialog.getByText('Connected', { exact: true }).evaluate((el) => el.scrollWidth > el.clientWidth);
      expect(cut).toBe(false); // it read "Conn…"
    } finally { await browser.close(); }
  },
  60000,
);
