// Each chat has its name in the tab and its own address, and the browser's Back button walks between chats (docs/adr/0027).
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const asset = (name) => fileURLToPath(new URL('../web/dist/' + name, import.meta.url));
const skip = !existsSync(executablePath) || !existsSync(asset('app.js'));
const chat = (id, title, ask, answer) => ({ id, title, msgs: [{ role: 'user', content: ask }, { role: 'assistant', content: answer }] });
const CHATS = [chat('c1', 'Bakery page', 'Make a bakery page', 'Here is the bakery.'), chat('c2', 'About comets', 'What is a comet?', 'Ice and dust.')];

test.skipIf(skip)('the tab and the address follow the open chat, and Back returns to the one before', async () => {
  const browser = await chromium.launch({ executablePath, args: ['--disable-features=MacAppCodeSignClone'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', (route) => {
      const path = new URL(route.request().url()).pathname;
      if (['/', '/app.js', '/app.css'].includes(path)) return route.fulfill({ path: asset(path === '/' ? 'index.html' : path.slice(1)) });
      return route.fulfill({ json: {} });
    });
    await page.goto('http://localhost/');
    await page.evaluate((chats) => localStorage.setItem('chat_history_v1', JSON.stringify(chats)), CHATS);
    await page.reload();
    const home = await page.title();
    const at = async (title, hash) => {
      await page.waitForFunction((want) => document.title === want[0] && location.hash === want[1], [title, hash]);
    };
    const row = (name) => page.getByText(name, { exact: true }).first();
    await row('Bakery page').click();
    await at('Bakery page · Flisk Chat', '#chat=c1');
    await row('About comets').click();
    await at('About comets · Flisk Chat', '#chat=c2');
    await page.getByText('Ice and dust.').waitFor();

    await page.goBack();
    await at('Bakery page · Flisk Chat', '#chat=c1');
    await page.getByText('Here is the bakery.').waitFor();
    await page.goBack();
    await at(home, '');
    await page.goForward();
    await at('Bakery page · Flisk Chat', '#chat=c1');

    // A reload opens the same chat. An address from another browser says why nothing opens.
    await page.reload();
    await page.getByText('Here is the bakery.').waitFor();
    await page.goto('http://localhost/?x#chat=nothere');
    await page.getByText('This chat is not in this browser. A chat opens only in the browser it was made in.').waitFor();
    await at(home, '');
    expect(errors).toEqual([]);
  } finally { await browser.close(); }
}, 60000);
