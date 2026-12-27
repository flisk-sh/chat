// Two accounts in one browser: an old tab changes nothing, and each account has its own chats and keys (src/account-tab.js).
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { accountTab } from '../src/account-tab.js';
import { chatPage } from '../src/app-page.js';
import { handle } from '../src/index.js';
import { appPage } from '../src/page.js';
import { makeSession } from './sessions.js';

const ORIGIN = 'https://chat.test';
const env = { PUBLIC_ORIGIN: ORIGIN, SESSION_SECRET: 's' };
const never = async () => { throw new Error('nothing may be called'); };
const cookieOf = async (login) => (await makeSession(env, login)).split(';')[0];
const send = (path, { method = 'POST', cookie, ...headers } = {}) => handle(new Request(ORIGIN + path, { method, headers: { cookie, origin: ORIGIN, 'content-type': 'application/json', ...headers }, ...(method === 'POST' ? { body: '{}' } : {}) }), env, { fetchImpl: never });

test('a tab from before a switch gets 409 for every call, and its Sign out signs nobody out', async () => {
  const cookie = await cookieOf('ben');
  for (const path of ['/api/run', '/api/connector-key', '/account/delete', '/reviews/delete']) {
    const res = await send(path, { cookie, 'x-flisk-account': 'ada' });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ oldTab: true });
  }
  expect((await send('/settings/data', { method: 'GET', cookie, 'x-flisk-account': 'ada' })).status).toBe(409);
  expect((await send('/api/run?as=ada', { method: 'GET', cookie, upgrade: 'websocket' })).status).toBe(409);
  const out = await send('/auth/signout?as=ada', { method: 'GET', cookie });
  expect(out.status).toBe(409);
  expect(out.headers.getSetCookie()).toEqual([]);
  // Connecting a service, or more access on GitHub, would land in the other account.
  for (const path of ['/connect/linear/start?as=ada', '/connect/github?as=ada', '/auth/start?again=1&as=ada']) expect((await send(path, { method: 'GET', cookie })).status).toBe(409);
});

test('a name with switch=1 is the account to offer, not an old tab', async () => {
  const res = await send('/auth/start?switch=1&as=ada', { method: 'GET', cookie: await cookieOf('ben') });
  expect(res.status).not.toBe(409);
});

test('the same account, a page from before this check, and a guest go on as they did', async () => {
  const cookie = await cookieOf('ben');
  expect((await send('/settings/data', { method: 'GET', cookie, 'x-flisk-account': 'ben' })).status).toBe(200);
  expect((await send('/settings/data', { method: 'GET', cookie })).status).toBe(200);
  expect((await send('/settings/data', { method: 'GET', cookie: await cookieOf('anon-0123456789abcdef'), 'x-flisk-account': 'ada' })).status).toBe(200);
  expect((await send('/auth/signout?as=ben', { method: 'GET', cookie })).status).toBe(303);
});

test('both pages name the account of the tab, and a guest page names none', () => {
  for (const page of [chatPage({ login: 'ben' }), appPage({ login: 'ben' })]) expect(page).toContain(accountTab('ben'));
  for (const page of [chatPage({ login: 'anon-0123456789abcdef', anon: true }), appPage({}), chatPage({})]) expect(page).not.toContain('window.chatKey=');
  expect(accountTab('</script>').match(/<\/script>/g)).toHaveLength(1);
});

const executablePath = process.env.CHROMIUM_PATH || chromium.executablePath();
const asset = (name) => fileURLToPath(new URL('../web/dist/' + name, import.meta.url));
test.skipIf(!existsSync(executablePath) || !existsSync(asset('app.js')))('in a browser: the chats and the keys of one account are not shown to the other, and come back', async () => {
  const browser = await chromium.launch({ executablePath });
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    let login = '';
    const sent = [];
    await context.route('**/*', async (route) => {
      const req = route.request(), url = new URL(req.url());
      if (url.hostname !== 'localhost') return route.fulfill({ body: '' });
      if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: chatPage(login ? { login, id: login === 'ada' ? 1 : 2 } : { login: 'anon-pending', anon: true }) });
      if (/^\/_app\/.*\.(js|css)$/.test(url.pathname)) return route.fulfill({ path: asset(url.pathname.endsWith('.js') ? 'app.js' : 'app.css') });
      if (url.pathname.startsWith('/api/') || url.pathname === '/settings/data') sent.push([login, req.headers()['x-flisk-account']]);
      return route.fulfill({ status: 200, json: {} });
    });
    const page = await context.newPage();
    const open = async (as, p = page) => { login = as; await p.goto('http://localhost/'); await p.getByLabel('Message input', { exact: true }).waitFor(); };
    const chat = (title) => JSON.stringify([{ id: title, title, at: Date.now(), history: [{ role: 'user', content: title }], turns: [{ uid: 1, task: title, answer: 'ok' }] }]);
    const put = (title, p = page) => p.evaluate((v) => localStorage.setItem(window.chatKey ? window.chatKey('chat_history_v1') : 'chat_history_v1', v), chat(title));

    await open('');
    await put('Ada first chat'); // as a guest: it stays for the account that signs in first
    await open('ada');
    await page.getByText('Ada first chat').first().waitFor();

    const other = await context.newPage();
    await open('ben', other);
    expect(await other.getByText('Ada first chat').count()).toBe(0);
    await put('Ben own chat', other);
    await open('ben', other);
    await other.getByText('Ben own chat').first().waitFor();
    // The old tab of ada writes to ada's own place, and says who it is.
    await put('Ada old tab');
    sent.length = 0;
    await page.evaluate(() => fetch('/api/memo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }));
    await page.evaluate(() => fetch(location.origin + '/api/memo', { method: 'POST', body: '{}' }));
    expect(sent).toEqual([['ben', 'ada'], ['ben', 'ada']]);
    const link = (href) => page.evaluate((h) => { const a = document.createElement('a'); a.href = h; document.body.append(a); a.addEventListener('click', (e) => e.preventDefault()); a.click(); return a.getAttribute('href'); }, href);
    expect(await link('/connect/linear/start')).toBe('/connect/linear/start?as=ada');
    expect(await link('/auth/start?again=1')).toBe('/auth/start?again=1&as=ada');
    expect(await link('/auth/start?switch=1')).toBe('/auth/start?switch=1');
    await open('ben', other);
    await other.getByText('Ben own chat').first().waitFor();
    expect(await other.getByText('Ada old tab').count()).toBe(0);

    await open('ada', other);
    await other.getByText('Ada old tab').first().waitFor();
    expect(await other.getByText('Ben own chat').count()).toBe(0);
  } finally { await browser.close(); }
}, 45000);
