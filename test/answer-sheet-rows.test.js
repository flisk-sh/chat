// On a phone "..." under an answer opens a sheet inside .ans-tools. The tap size of the small buttons there reached the rows of the
// sheet, so each label stood above its icon.
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { LAB_CHIP } from '../src/starter-chips.js';
import { labFor } from '../src/starters.js';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const asset = (name) => fileURLToPath(new URL('../web/dist/' + name, import.meta.url));

test.skipIf(!existsSync(executablePath) || !existsSync(asset('app.js')))('each row of the answer menu on a phone has its label beside its icon', async () => {
  const browser = await chromium.launch({ executablePath });
  try {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage();
    page.setDefaultTimeout(10000);
    const events = [{ type: 'answer', text: labFor(LAB_CHIP.prompt) }, { type: 'done', ms: 5 }];
    await page.route('**/*', (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"></head><body><div id="root"></div><script>window.__BOOT__={"login":"guest","anon":true}</script><script type="module" src="/app.js"></script></body></html>' });
      if (['/app.js', '/app.css'].includes(path)) return route.fulfill({ path: asset(path.slice(1)) });
      if (path === '/api/run') return route.fulfill({ contentType: 'application/x-ndjson', body: events.map((e) => JSON.stringify(e) + '\n').join('') });
      return route.fulfill({ json: {} });
    });
    await page.goto('http://localhost/');
    await page.getByRole('button', { name: LAB_CHIP.label, exact: true }).tap();
    await page.getByRole('button', { name: 'Send', exact: true }).tap();
    const more = page.getByRole('button', { name: 'More actions for this answer', exact: true });
    await more.tap();
    await page.locator('dialog[open] li:has(button)').first().waitFor();
    await page.waitForTimeout(800); // the sheet slides up
    const rows = await page.locator('dialog[open] li:has(button)').evaluateAll((all) => all.map((li) => {
      // The words themselves: the button around them can be taller than they are.
      const mid = (e) => { const g = document.createRange(); g.selectNodeContents(e); const r = (e.tagName === 'svg' ? e : g).getBoundingClientRect(); return r.y + r.height / 2; };
      return { label: li.innerText.trim(), height: li.getBoundingClientRect().height, off: Math.abs(mid(li.querySelector('svg')) - mid(li.querySelector('button'))) };
    }));
    expect(rows.map((r) => r.label)).toEqual(['Copy', 'Copy as Markdown', 'Download as .md', 'Quote in message', 'Try again']);
    for (const r of rows) {
      expect(r.off, r.label).toBeLessThan(2);
      expect(r.height, r.label).toBeGreaterThanOrEqual(44);
    }
    // The small button itself keeps its size.
    expect((await more.evaluate((e) => e.offsetHeight))).toBeGreaterThanOrEqual(40);
  } finally { await browser.close(); }
}, 30000);
