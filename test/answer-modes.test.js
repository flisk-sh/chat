// The three answer modes above the composer (docs/adr/0002).
import {test, expect} from 'bun:test';
import {existsSync, readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {frame, readSlash, ASK_QUESTIONS} from '../web/src/modes-logic.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('quick answer sends the words as typed', () => {
  expect(frame('  plan a launch ', 'fast')).toBe('plan a launch');
});

test('take your time adds one line and keeps the words', () => {
  const t = frame('plan a launch', 'long');
  expect(t.startsWith('plan a launch')).toBe(true);
  expect(t).toContain('Take your time');
});

test('ask me first adds only the answers that were filled in', () => {
  const t = frame('plan a launch', 'ask', ['mums', '', 'ten students']);
  expect(t).toContain('- ' + ASK_QUESTIONS[0] + ' mums');
  expect(t).toContain('- ' + ASK_QUESTIONS[2] + ' ten students');
  expect(t).not.toContain(ASK_QUESTIONS[1]);
  expect(frame('plan a launch', 'ask', [])).toBe('plan a launch');
});

test('/fast, /ask and /long at the start pick the mode and are removed', () => {
  expect(readSlash('/long plan a launch')).toEqual({answer: 'long', rest: 'plan a launch'});
  expect(readSlash('/ASK')).toEqual({answer: 'ask', rest: ''});
  expect(readSlash('plan /long later')).toBe(null);
  expect(readSlash('/longer')).toBe(null);
});

test('the page still sends mode ask to the server and shows the control above the composer', () => {
  const app = read('web/src/App.jsx');
  expect(app).toContain("const mode = 'ask';");
  expect(app).toContain('<AnswerBar value={answer}');
  expect(app).toContain('send: frame(');
  expect(read('src/app.generated.js')).toContain('Questions first');
});

test('shortcuts: command 1 to 3, command K, hold command to show them, and a skip key for the questions', () => {
  const m = read('web/src/Modes.jsx');
  expect(m).toContain("['1', '2', '3'].indexOf(e.key)");
  expect(m).toContain("e.key?.toLowerCase() === 'k'");
  expect(m).toContain("e.key === 'Escape'");
});

test('take your time sends the plain words as the quick answer and a second request with the long line', () => {
  const app = read('web/src/App.jsx');
  expect(app).toContain("send: picked1 === 'long' ? undefined : frame(words, picked1), fast: picked1 === 'fast', long: picked1 === 'long'");
  expect(read('web/src/App.jsx')).toContain("runTask({...payload, task: frame(payload.task, 'long')");
  // Only a Quick answer in a plain chat asks for the server's quick path; the Take your time request keeps its own mode.
  expect(app).toContain("mode: how === 'fast' && m === 'chat' ? 'fast' : m");
  expect(app).toContain('<LongPill long={x.long}');
  const m = read('web/src/Modes.jsx');
  expect(m).toContain("e.altKey && e.key === 'Enter'");
  expect(m).toContain('Switch to this answer');
});

test('the command menu also runs the chat actions: new chat, plugins, model, computers, attach, dictate, talk, settings', () => {
  const app = read('web/src/App.jsx');
  for (const id of ['new', 'plugins', 'model', 'computers', 'attach', 'dictate', 'talk', 'settings']) expect(app).toContain("{id: '" + id + "', label:");
  expect(read('web/src/Modes.jsx')).toContain("'do:' + x.id");
});

test('dogfood fixes: each long run keeps its own controller, the chip follows a typed slash, short names on a phone, no cue on touch, card in the flow', () => {
  const app = read('web/src/App.jsx'), m = read('web/src/Modes.jsx');
  expect(app).toContain('longCtl.current.push(ac)');
  expect(app).not.toContain('longCtl.current.abort()');
  expect(app).toContain('const sl = readSlash(value)');
  expect(app).toContain('placeholder={PLACEHOLDER[answer]');
  expect(m).toContain("const SHORT = {fast: 'Quick', ask: 'Ask me', long: 'Take time'}");
  expect(m).toContain('aria-label={m.name}');
  expect(m).not.toContain("position: 'absolute', bottom: 'calc(100% + 8px)'");
});

test('Studio wears the chat look: the address and a message carry light or dark, and the address never changes', async () => {
    const st = await Bun.file(new URL('../web/src/Studio.jsx', import.meta.url)).text();
    expect(st).toContain("scheme === 'earth' ? 'dark'");
    expect(st).toContain("'?embed=1&mode='");
    expect(st).toContain("type: 'mode'");
    expect(st).toContain('src={studioSrc(first.current, view)}');
    const app = await Bun.file(new URL('../web/src/App.jsx', import.meta.url)).text();
    expect(app).toContain('<StudioPanel scheme={scheme}');
});

test('take your time shares one request id across the pair and surfaces 429 limitInfo on the long pill (#850)', () => {
  const app = read('web/src/App.jsx');
  expect(app).toContain('crypto.randomUUID()');
  expect(app).toContain('longOf: rid');
  expect(app).toContain('res.status === 429 ? limitInfo(res.body, payload.task) : undefined');
  const m = read('web/src/Modes.jsx');
  expect(m).toContain('Daily limit reached');
  expect(m).toContain('resetText(limit.resetsIn)');
  const srv = read('src/index.js');
  expect(srv).toContain('body.longOf');
  expect(srv).toContain('long-rid');
  expect(read('docs/adr/0002-answer-modes-visible.md')).not.toContain('40 answers a day');
});

const executablePath = process.env.CHROMIUM_PATH || chromium.executablePath();
const asset = (name) => fileURLToPath(new URL('../web/dist/' + name, import.meta.url));

for (const action of ['Start', 'Skip', 'Escape']) {
  test.skipIf(!existsSync(executablePath) || !existsSync(asset('app.js')))(`Ask me first keeps the prompt visible and focused until ${action}`, async () => {
    const browser = await chromium.launch({executablePath});
    try {
      const page = await browser.newPage();
      page.setDefaultTimeout(10000);
      const tasks = [];
      await page.route('**/*', (route) => {
        const path = new URL(route.request().url()).pathname;
        if (path === '/api/run') {
          tasks.push(route.request().postDataJSON().task);
          return route.fulfill({contentType: 'text/event-stream', body: 'data: {"type":"answer","text":"Done"}\n\n'});
        }
        if (['/', '/app.js', '/app.css'].includes(path)) return route.fulfill({path: asset(path === '/' ? 'index.html' : path.slice(1))});
        return route.fulfill({json: {}});
      });
      await page.goto('http://localhost/');
      const task = 'Build a bakery landing page';
      const composer = page.getByLabel('Message input', {exact: true});
      await composer.fill('/ask ' + task);
      await composer.press('Enter');
      const first = page.getByPlaceholder('Who is it for?');
      await first.waitFor();
      await page.waitForFunction(() => document.activeElement?.placeholder === 'Who is it for?');
      expect(await page.getByText(task, {exact: true}).isVisible()).toBe(true);
      expect(await page.getByTestId('turn-status').textContent()).toContain('A few quick questions: ' + task);
      expect(tasks).toEqual([]);
      await first.fill('Local families');
      if (action === 'Escape') await first.press('Escape');
      else await page.getByRole('button', {name: action, exact: true}).click();
      await first.waitFor({state: 'hidden'});
      await page.waitForFunction(() => localStorage.getItem('chat_history_v1'));
      expect(tasks).toEqual([action === 'Start' ? task + '\n\nWhat I know:\n- Who is it for? Local families' : task]);
      expect(await page.getByText(task, {exact: true}).last().isVisible()).toBe(true);
      await page.close();
    } finally { await browser.close(); }
  }, 45000);
}

// Opens the page with "Ask me first" and one task waiting; `tasks` holds every task that was sent.
async function withQuestions(options, work) {
  const browser = await chromium.launch({executablePath});
  try {
    const page = await browser.newPage(options);
    page.setDefaultTimeout(10000);
    const tasks = [];
    await page.route('**/*', (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/run') {
        tasks.push(route.request().postDataJSON().task);
        return route.fulfill({contentType: 'text/event-stream', body: 'data: {"type":"answer","text":"Done"}\n\n'});
      }
      if (['/', '/app.js', '/app.css'].includes(path)) return route.fulfill({path: asset(path === '/' ? 'index.html' : path.slice(1))});
      return route.fulfill({json: {}});
    });
    await page.goto('http://localhost/');
    const send = async (text) => {
      await page.getByLabel('Message input', {exact: true}).fill(text);
      await page.getByRole('button', {name: 'Send', exact: true}).click();
    };
    await send('/ask First task');
    await page.waitForFunction(() => document.activeElement?.placeholder === 'Who is it for?');
    await work({page, tasks, send});
  } finally { await browser.close(); }
}
const noBrowser = !existsSync(executablePath) || !existsSync(asset('app.js'));

test.skipIf(noBrowser)('Ask me first: a second message is added to the waiting task, and Escape in a menu does not send it', () => withQuestions({}, async ({page, tasks, send}) => {
  await page.getByPlaceholder('Who is it for?').fill('Local families');
  await send('Second task');
  await page.getByText('Second task').first().waitFor();
  await page.getByRole('button', {name: /^More: model/}).click();
  const row = page.getByText('Attach files', {exact: true}).filter({visible: true}).first();
  await row.waitFor();
  await page.keyboard.press('Escape');
  await row.waitFor({state: 'hidden'});
  await page.waitForTimeout(300);
  expect(tasks).toEqual([]);
  await page.getByRole('button', {name: 'Start', exact: true}).click();
  await page.waitForFunction(() => localStorage.getItem('chat_history_v1'));
  expect(tasks).toEqual(['First task\n\nSecond task\n\nWhat I know:\n- Who is it for? Local families']);
}), 45000);

test.skipIf(noBrowser)('Ask me first at 320px: Start and Skip are whole words, no keyboard keys, questions are 44px high', () => withQuestions({viewport: {width: 320, height: 640}, isMobile: true, hasTouch: true}, async ({page}) => {
  for (const name of ['Start', 'Skip']) {
    const cut = await page.getByRole('button', {name, exact: true}).evaluate((b) => [b, ...b.querySelectorAll('*')].some((e) => e.scrollWidth > e.clientWidth && getComputedStyle(e).textOverflow === 'ellipsis'));
    expect(cut).toBe(false);
  }
  expect(await page.locator('.ask-first kbd').filter({visible: true}).count()).toBe(0);
  expect((await page.locator('.ask-first .astryx-text-input').first().boundingBox()).height).toBeGreaterThanOrEqual(44);
}), 45000);
