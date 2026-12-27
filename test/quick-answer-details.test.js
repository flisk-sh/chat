import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { appAsset, chatPage } from '../src/app-page.js';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const routeRows = [
  { type: 'reroute', text: 'Flisk Wolf is busy, switching to nemotron-3.5-lightning (OpenRouter, free)' },
  { type: 'model', name: 'nemotron-3.5-lightning (OpenRouter, free)' },
];

test.skipIf(!existsSync(executablePath) || !existsSync(new URL('../web/dist/app.js', import.meta.url)))(
  'Quick answer shows the answer before collapsed, keyboard-accessible routing details, but keeps real actions visible',
  async () => {
    const browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] });
    try {
      for (const width of [320, 390, 1280]) {
        const page = await browser.newPage({ viewport: { width, height: 844 } });
        page.setDefaultTimeout(8000);
        let run = 0;
        await page.route('**/*', async (route) => {
          const url = new URL(route.request().url());
          if (url.hostname === 'localhost') {
            if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: chatPage({ login: 'anon-0123456789abcdef', anon: true }) });
            if (url.pathname === '/api/run') {
              const request = route.request().postDataJSON();
              expect(request.mode).toBe('fast');
              const events = [...routeRows, ...(run++ ? [{type: 'search', query: 'weather'}] : []), { type: 'answer', text: '391' }, { type: 'done', ms: 500 }];
              return route.fulfill({ contentType: 'application/x-ndjson', body: events.map((ev) => JSON.stringify(ev)).join('\n') + '\n' });
            }
            const asset = appAsset(url.pathname);
            if (asset) return route.fulfill({ contentType: asset.headers.get('content-type'), body: Buffer.from(await asset.arrayBuffer()) });
          }
          return route.fulfill({ json: {} });
        });
        await page.goto('http://localhost/');
        async function send(task) {
          await page.getByLabel('Message input').click();
          await page.keyboard.type(task);
          await page.getByLabel('Message input').getByText(task, {exact: true}).waitFor();
          // Send and Stop are one button, and the page ignores a press in the half second after it changed (skipLatePress in App.jsx).
          await page.getByRole('button', {name: 'Send', exact: true}).waitFor();
          await page.waitForTimeout(600);
          // The message has to leave the page: without this a lost press looks like a missing row further down.
          await Promise.all([page.waitForRequest((r) => r.url().endsWith('/api/run') && r.postData().includes(task)), page.getByRole('button', {name: 'Send', exact: true}).click()]);
        }
        await send('what is 17 times 23? answer with just the number');
        const answer = page.getByText('391', {exact: true});
        await answer.waitFor();
        const details = page.locator('details').filter({has: page.getByText('Model details', {exact: true})});
        await details.waitFor();
        expect(await details.getAttribute('open')).toBeNull();
        expect((await answer.boundingBox()).y).toBeLessThan((await details.boundingBox()).y);
        expect(await details.getByText(/nemotron-3.5-lightning/).isVisible()).toBe(false);
        const summary = details.locator('summary');
        await summary.focus();
        await page.keyboard.press('Enter');
        expect(await details.getByText(/nemotron-3.5-lightning/).isVisible()).toBe(true);
        await page.keyboard.press('Enter');
        expect(await details.getAttribute('open')).toBeNull();
        await send('search for weather');
        await page.getByText('Searching the web: weather', {exact: true}).waitFor();
        expect(await details.count()).toBe(1);
        if (process.env.DETAILS_SHOT) await page.screenshot({path: `${process.env.DETAILS_SHOT}-${width}.png`});
        await page.close();
      }
    } finally { await browser.close(); }
  }, 90000,
);
