// The Chat page of a project in the real page (docs/adr/0028): Platform names the repository, a change is asked for, read, and saved or
// not. Chat's server is the real one; only connectors, Platform's page and the answer of the AI are fakes.
import {afterAll, beforeAll, expect, test} from 'bun:test';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright';
import {previewOf} from '../src/connectors-gateway.js';
import {handle} from '../src/index.js';
import {makeSession} from './sessions.js';
import {REPO, REPO_ENV, fakeGithub} from './repo-fake.js';

const executablePath = process.env.CHROMIUM_PATH || chromium.executablePath();
const skip = !existsSync(executablePath);
const ORIGIN = 'https://chat.test', PLATFORM = 'https://platform.flisk.si', SHOT = process.env.REPO_SHOT;
const long = ['@@ -1,1 +1,90 @@', ...Array.from({length: 90}, (_, i) => `+line ${i}`)].join('\n');
const PREVIEW = {repo: REPO, private: true, branch: 'flisk/new-price-x1y2', newBranch: true, into: 'main', title: 'Settings', files: [
  {path: 'src/price.js', status: 'changed', added: 1, removed: 1, patch: '@@ -1,2 +1,2 @@\n-export const price = 10;\n+export const price = 12;\n+<img src=x onerror=alert(1)>\n Save', hiddenCharacters: true},
  {path: 'src/long.js', status: 'added', added: 90, removed: 0, patch: long},
]};
let browser;
beforeAll(async () => { if (!skip) browser = await chromium.launch({executablePath}); });
afterAll(async () => { await browser?.close(); });

async function open({width = 390, height = 844, level = '2', from = PLATFORM, repo = REPO, preview = PREVIEW, login = 'ann', path = '/embed'} = {}) {
  const github = fakeGithub(), sent = [], env = {...REPO_ENV, REPO_CODING: level, PUBLIC_ORIGIN: ORIGIN, SESSION_SECRET: 's'};
  github.waiting.set('change1', {files: []});
  const cookie = (await makeSession(env, login)).split(';')[0];
  const page = await browser.newPage({viewport: {width, height}, hasTouch: width < 800});
  page.setDefaultTimeout(8000);
  await page.route('**/*', async (route) => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin === from) return route.fulfill({contentType: 'text/html', body: `<body style="margin:0"><iframe src="${ORIGIN}${path}" style="border:0;width:100%;height:100vh"></iframe><script>addEventListener('message',(e)=>{if(e.data.type==='chat:ready')e.source.postMessage({type:'chat:context',context:'A shop',repo:window.repoName},'*')})</script>`});
    if (url.origin !== ORIGIN) return route.abort();
    if (url.pathname === '/api/run') {
      const body = req.postDataJSON();
      sent.push(body);
      const events = body.repo ? [{type: 'answer', text: 'The price goes to 12. ![x](https://evil.test/?a) [here](https://evil.test)\n\nBranch: flisk/new-price-x1y2'}, {type: 'pending', pending: {id: 'change1', summary: 'Save', args: {}, code: true, preview: previewOf(preview)}}] : [{type: 'answer', text: 'Hello'}];
      return route.fulfill({contentType: 'application/x-ndjson', body: [...events, {type: 'done'}].map((e) => JSON.stringify(e)).join('\n') + '\n'});
    }
    if (url.pathname === '/settings/data') return route.fulfill({json: {named: true, github: false, usage: []}});
    if (url.pathname.startsWith('/api/') && !url.pathname.includes('/pending/')) return route.fulfill({json: {}});
    const res = await handle(new Request(url, {method: req.method(), headers: {cookie, origin: ORIGIN, 'content-type': 'application/json'}, ...(req.method() === 'POST' ? {body: req.postData() || ''} : {})}), env, {fetchImpl: github.fetchImpl});
    return route.fulfill({status: res.status, headers: Object.fromEntries([...res.headers].filter(([k]) => !/content-security|x-frame/.test(k))), body: Buffer.from(await res.arrayBuffer())});
  });
  await page.addInitScript((name) => { window.repoName = name; }, repo);
  await page.goto(from);
  const chat = page.frameLocator('iframe');
  const input = chat.locator('.astryx-chat-composer-input [contenteditable], .astryx-chat-composer-input textarea').first();
  await input.waitFor();
  const say = async (words) => { await input.fill(words); if (width < 800) await chat.locator('.astryx-chat-composer button').last().click(); else await input.press('Enter'); };
  const button = (name) => chat.getByRole('button', {name, exact: true});
  const shot = async (n) => { if (SHOT) await page.screenshot({path: `${SHOT}-${width}-${n}.png`}); };
  return {page, chat, input, say, button, shot, sent, github};
}

for (const [width, height] of [[390, 844], [320, 640], [1280, 800]]) {
  test.skipIf(skip)(`a change is read whole and saved with one press at ${width}`, async () => {
    const {page, chat, say, button, shot, sent, github} = await open({width, height});
    await chat.getByText('Working on').waitFor();
    await shot('start');
    await say('Raise the price to 12');
    const card = chat.locator('.code-card');
    await card.waitFor();
    expect(sent[0]).toMatchObject({task: 'Raise the price to 12', repo: REPO});
    expect(Object.keys(sent[0]).sort()).toEqual(['ai', 'history', 'repo', 'task']);
    // Lines and names are shown as they are: no HTML, and a file name or a line that is a word of the page stays as it is.
    expect(await card.locator('.code-lines').first().textContent()).toBe(PREVIEW.files[0].patch + '\n');
    expect(await chat.locator('.code-card img, .mail-answer img, .mail-answer a').count()).toBe(0);
    await chat.getByText('invisible characters').waitFor();
    expect(await card.locator('.code-lines').count()).toBe(1);
    await button('Show 91 lines').click();
    expect(await card.locator('.code-lines').nth(1).textContent()).toBe(long + '\n');
    await button('Hide the lines').click();
    for (const name of ['Save to GitHub', 'Do not save']) {
      const b = await button(name).boundingBox();
      expect([name, b.height >= 44, b.x >= 0 && b.x + b.width <= width]).toEqual([name, true, true]);
    }
    expect(await chat.locator('html').evaluate((e) => e.scrollWidth <= innerWidth)).toBe(true);
    await card.scrollIntoViewIfNeeded();
    await shot('card');
    await button('Save to GitHub').click();
    const link = chat.getByRole('link', {name: 'Open the pull request'});
    await link.waitFor();
    expect(await link.getAttribute('href')).toBe('https://github.com/ann/shop/pull/7');
    expect(github.saved).toHaveLength(1);
    expect(await button('Save to GitHub').count() + await button('Do not save').count()).toBe(0);
    await shot('saved');
    await page.close();
  }, 30_000);
}

test.skipIf(skip)('"Do not save" saves nothing, and a message without the code carries nothing of it', async () => {
  const {page, chat, say, button, sent, github} = await open({width: 1280, height: 800});
  await chat.getByText('Working on').waitFor();
  await say('Raise the price to 12');
  await button('Do not save').click();
  await chat.getByText('Nothing changed on GitHub').waitFor();
  expect(github.saved).toEqual([]);
  await button('Ask something else').click();
  await say('Hello there, how are you?');
  await chat.getByText('Hello', {exact: true}).waitFor();
  expect(sent[1].repo).toBeUndefined();
  expect(sent[1]).toMatchObject({project: true, history: []});
  await page.close();
}, 30_000);

test.skipIf(skip)('a change whose lines are not there cannot be saved', async () => {
  const {page, chat, say, button} = await open({width: 1280, height: 800, preview: {...PREVIEW, files: []}});
  await chat.getByText('Working on').waitFor();
  await say('Raise the price to 12');
  await chat.getByText('cannot be saved from here').waitFor();
  expect(await button('Save to GitHub').count()).toBe(0);
  await page.close();
}, 30_000);

test.skipIf(skip)('only Platform may name a repository, only in the right form, and only with the switch on', async () => {
  for (const opts of [{from: 'https://grow.flisk.si'}, {repo: '../../x'}, {level: '0'}]) {
    const {page, chat, say, sent} = await open({width: 1280, height: 800, ...opts});
    await say('Hello there, how are you?');
    await chat.getByText('Hello', {exact: true}).waitFor();
    expect(await chat.locator('.project-repo').count()).toBe(0);
    expect(sent[0].repo).toBeUndefined();
    await page.close();
  }
}, 40_000);

test.skipIf(skip)('step 1 names the repository and offers what is not connected', async () => {
  const {page, chat, button, shot, say, sent} = await open({level: '1'});
  await chat.getByText('Working on').waitFor();
  expect(await chat.getByRole('link', {name: 'Connect GitHub'}).getAttribute('href')).toBe('/auth/start?again=1');
  await button('Connect a computer').waitFor();
  await shot('step1');
  await say('Hello there, how are you?');
  await chat.getByText('Hello', {exact: true}).waitFor();
  expect(sent[0].repo).toBeUndefined();
  await page.close();
}, 30_000);
