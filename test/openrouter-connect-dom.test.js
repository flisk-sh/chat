// "Sign in with OpenRouter" from the limit card, in a real browser on the built page: after the login the person's own account answers,
// on a free model, and the task waits in the box for one press on Send. Before this the key was saved and the limited free AI stayed chosen.
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const asset = (name) => fileURLToPath(new URL('../web/dist/' + name, import.meta.url));
const skip = !existsSync(executablePath) || !existsSync(asset('app.js'));
const TASK = 'What is 3+3? Just the number.';
const CORS = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*'};

test.skipIf(skip)('a login with OpenRouter switches the AI to a free model of that account, with the task back in the box', async () => {
  const browser = await chromium.launch({executablePath});
  try {
    const page = await browser.newPage({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true});
    page.setDefaultTimeout(10000);
    const runs = [];
    let logins = 0;
    await page.addInitScript(() => { window.__BOOT__ = {login: 'guest', anon: true}; });
    await page.route('**/*', (route) => {
      const req = route.request(), url = new URL(req.url());
      if (url.hostname === 'openrouter.ai') {
        if (req.method() === 'OPTIONS') return route.fulfill({status: 204, headers: CORS});
        if (url.pathname === '/auth') { logins++; return route.fulfill({contentType: 'text/html', body: "<script>location.href = 'http://localhost/?code=ok'</script>"}); }
        if (url.pathname === '/api/v1/auth/keys') return route.fulfill({headers: CORS, json: {key: 'sk-or-v1-made-up'}});
        return route.fulfill({headers: CORS, json: {data: [
          {id: 'some/paid-model', name: 'Paid', pricing: {prompt: '0.00001'}},
          {id: 'google/gemma-4-26b-a4b-it:free', name: 'Google: Gemma 4 26B (free)', pricing: {prompt: '0'}, architecture: {input_modalities: ['text', 'image']}},
        ]}});
      }
      if (['/', '/app.js', '/app.css'].includes(url.pathname)) return route.fulfill({path: asset(url.pathname === '/' ? 'index.html' : url.pathname.slice(1))});
      if (url.pathname === '/api/run') {
        const body = JSON.parse(req.postData());
        runs.push(body);
        if (body.ai.ai === 'wolf') return route.fulfill({status: 429, json: {error: 'You used all 10 free tasks today', limit: 10, resetsIn: 3000}});
        return route.fulfill({contentType: 'application/x-ndjson', body: JSON.stringify({type: 'answer', text: 'Six.'}) + '\n'});
      }
      return route.fulfill({json: {}});
    });
    const box = page.getByLabel('Message input', {exact: true});
    const own = {ai: 'openrouter', key: 'sk-or-v1-made-up', model: 'google/gemma-4-26b-a4b-it:free'};
    const ask = async () => { await box.fill(TASK); await page.getByRole('button', {name: /^Send/}).first().click(); await page.getByText('Daily limit reached').waitFor(); };

    const send = async () => {
      await page.getByText('OpenRouter connected. Your key is saved in this browser.').waitFor();
      expect((await box.innerText()).trim()).toBe(TASK);
      await page.waitForTimeout(600); // Send ignores a press in the half second after a turn ends
      await page.getByRole('button', {name: /^Send/}).first().click();
      await page.getByText('Six.').first().waitFor();
    };

    await page.goto('http://localhost/');
    await ask();
    await page.getByRole('button', {name: 'Sign in with OpenRouter, free'}).click();
    await send();
    expect(runs).toHaveLength(2);
    expect(runs[1].ai).toMatchObject(own);
    expect(runs[1].task).toContain(TASK);
    expect((await box.innerText()).trim()).toBe('');

    // Another day in a new tab: the same account answers, without a press.
    const newTab = async () => { await page.evaluate(() => sessionStorage.clear()); await page.goto('http://localhost/'); };
    const chip = page.locator('.astryx-chat-composer').getByRole('button', {name: 'Google: Gemma 4 26B (free)'.replace(/^[^:]*: /, '')});
    await newTab();
    await chip.waitFor();
    await box.fill(TASK);
    await page.getByRole('button', {name: /^Send/}).first().click();
    await page.getByText('Six.').first().waitFor();
    expect(runs.at(-1).ai).toMatchObject({...own, vision: true});

    // Back to the free AI in "Connect your AI". The key stays, so one press on the limit card goes on without a second login.
    const windowOpen = page.getByRole('dialog', {name: 'Connect your AI'});
    await page.waitForTimeout(600);
    await chip.click();
    await page.waitForTimeout(400); // the opening animation
    const fits = await windowOpen.evaluate((el) => ({low: [...el.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().height < 44).map((b) => b.textContent), wide: el.scrollWidth > el.clientWidth}));
    expect(fits).toEqual({low: [], wide: false});
    await windowOpen.getByRole('button', {name: 'Use the free AI'}).click();
    await newTab();
    await ask();
    await page.getByRole('button', {name: 'Keep going free on my OpenRouter'}).click();
    await send();
    expect(await page.getByText('Daily limit reached').count()).toBe(0);
    expect(runs).toHaveLength(5);
    expect(runs[4].ai).toMatchObject(own);
    expect(logins).toBe(1);

    // Disconnect: the key is gone, the free AI answers again, also in a new tab.
    await page.waitForTimeout(600);
    await chip.click();
    await windowOpen.getByRole('button', {name: 'Disconnect OpenRouter'}).click();
    await windowOpen.getByRole('button', {name: 'Connect OpenRouter'}).waitFor();
    expect(await chip.count()).toBe(0);
    await newTab();
    await ask();
    expect(await page.getByRole('button', {name: 'Sign in with OpenRouter, free'}).count()).toBe(1);
  } finally { await browser.close(); }
}, 45000);
