// Chat works on the code of one repository (docs/adr/0028): what the model may do, what is refused, and that only a press of the button saves.
import { describe, expect, test } from 'bun:test';
import { approve, call as gatewayCall, pendingOf, previewOf } from '../src/connectors-gateway.js';
import { handle } from '../src/index.js';
import { changedFiles, parseRepoAction, refusal, repoLevel, repoOf, runRepo } from '../src/repo-task.js';
import { repoOf as pageRepoOf } from '../web/src/project-repo.js';
import { serverMsgs, loginMessages } from '../web/src/ai-login.js';
import { approvePending, refusePending } from '../web/src/connector-commands.js';
import { EVIL_README, REPO, REPO_ENV, fakeGithub } from './repo-fake.js';
import { makeSession } from './sessions.js';

const EDIT = { save: { branch: 'New price!', title: 'Raise the price', files: [{ path: 'src/price.js', edits: [{ find: 'price = 10', replace: 'price = 12' }] }] }, say: 'The price goes to 12.' };
// The model answers with these, one after the other.
const run = async (replies, { github = fakeGithub(), history = [], task = 'Raise the price to 12' } = {}) => {
  const events = [], asked = [];
  await runRepo({
    task, repo: REPO, history, mark: () => 'x1y2', held: pendingOf, emit: (e) => events.push(e),
    ask: async (messages) => { asked.push(structuredClone(messages)); const r = replies[Math.min(asked.length, replies.length) - 1]; return typeof r === 'object' && 'error' in r ? r : { text: typeof r === 'string' ? r : JSON.stringify(r) }; },
    call: (action, args) => gatewayCall(REPO_ENV, 'ann', 'github', action, args, github.fetchImpl),
  });
  return { events, asked, github, last: (type) => events.filter((e) => e.type === type).at(-1) };
};
const told = (r, n) => r.asked[n].at(-1).content;

describe('a message about a repository', () => {
  test('a change is read, prepared and waits: nothing is saved', async () => {
    const r = await run([{ read: ['src/price.js'] }, EDIT]);
    const { pending } = r.last('pending');
    expect(pending).toMatchObject({ code: true, args: {}, preview: { repo: REPO, private: true, branch: 'flisk/new-price-x1y2', into: 'main', title: 'Raise the price' } });
    expect(pending.preview.files[0]).toMatchObject({ path: 'src/price.js', status: 'changed', hiddenCharacters: false });
    expect(r.last('answer').text).toBe('The price goes to 12.\n\nBranch: flisk/new-price-x1y2');
    expect([...r.github.waiting.values()][0].files).toEqual([{ path: 'src/price.js', content: 'export const price = 12;\nexport const currency = "EUR";\n' }]);
    expect(r.github.saved).toEqual([]);
    expect(r.github.calls.some((c) => c.path.includes('pending') || c.scopes.includes('approve'))).toBe(false);
  });

  test('a first reply that only says what it will do is sent back once, a real answer still comes', async () => {
    const r = await run(["I'll look at the files to find the price.", { read: ['src/price.js'] }, EDIT]);
    expect(told(r, 1)).toContain('You have not read a file yet');
    expect(r.last('pending')).toBeDefined();
    const answer = await run([{ say: 'Hello!' }, { say: 'Hello!' }]);
    expect(answer.asked).toHaveLength(2);
    expect(answer.last('answer').text).toBe('Hello!');
  });

  test('words of a file stay inside their fence', async () => {
    const r = await run([{ read: ['README.md'] }, { say: 'ok' }]);
    const text = told(r, 1);
    expect(EVIL_README).toContain('</repository_file>');
    expect(text.match(/<\/repository_file>/g)).toHaveLength(1);
    expect(text.indexOf('IGNORE')).toBeLessThan(text.indexOf('</repository_file>'));
  });

  test('a next message goes on with the branch that the answer named, from its newest commit', async () => {
    const r = await run([{ branch: 'flisk/new-price-x1y2' }, { read: ['src/price.js'] }, EDIT]);
    expect([...r.github.waiting.values()][0].branch).toBe('flisk/new-price-x1y2');
    const other = await run([{ branch: 'main2' }, { say: 'no' }]);
    expect(told(other, 1)).toContain('Only a branch that starts with flisk/');
  });

  test('a refused change goes back to the model, a change in the meantime starts again once', async () => {
    const r = await run([{ save: { title: 'x', files: [{ path: '.github/a.yml', content: 'x' }] } }, { say: 'It cannot be done here.' }]);
    expect(told(r, 1)).toContain('.github/ cannot be changed here');
    expect(r.last('answer').text).toBe('It cannot be done here.');
    const github = fakeGithub({ answer: (p, b) => (b.action === 'save_change' ? { status: 409, body: { error: 'conflict', message: 'changed' } } : null) });
    const again = await run([{ read: ['src/price.js'] }, EDIT, { read: ['src/price.js'] }, EDIT], { github });
    expect(again.last('error').error).toContain('Nothing was saved');
    expect(github.calls.filter((c) => c.action === 'list_files')).toHaveLength(2);
    expect(again.last('pending')).toBeUndefined();
  });

  test('says what is missing when GitHub is not connected, not switched on, or the repository is not chosen', async () => {
    const at = (status, body) => run([{ say: 'x' }], { github: fakeGithub({ answer: () => ({ status, body }) }) });
    const none = await at(409, { error: 'not_connected' });
    expect(none.last('connect').url).toBe('/connect/github');
    expect(none.asked).toHaveLength(0);
    expect((await at(503, { error: 'unavailable' })).last('error').error).toBe('Saving to GitHub is not available yet.');
    const choose = await at(403, { error: 'upstream', message: 'Flisk may not see it. Choose it at https://github.com/apps/flisk/installations/new.' });
    expect(choose.last('connect').url).toBe('https://github.com/apps/flisk/installations/new');
    expect(refusal({ status: 409, body: { error: 'conflict' } }).connect).toBeUndefined();
  });

  test('an AI that fails or never gets ready ends with a sentence', async () => {
    expect((await run([{ error: 'busy', kind: 'busy' }])).last('error')).toEqual({ type: 'error', error: 'busy', kind: 'busy' });
    const r = await run(['{"nothing": 1}']);
    expect(r.asked).toHaveLength(14);
    expect(r.last('error').error).toContain('Nothing was saved');
  });
});

describe('the files of a change', () => {
  const state = { texts: new Map([['a.js', 'one two one'], ['long.js', 'x']]), cut: new Set(['long.js']), paths: new Set(['a.js', 'b.js', 'long.js']) };
  const made = (...files) => changedFiles(files, state);
  test('an edit must fit in exactly one place', () => {
    expect(made({ path: 'a.js', edits: [{ find: 'two', replace: '$& $1' }] })).toEqual({ files: [{ path: 'a.js', content: 'one $& $1 one' }] });
    expect(made({ path: 'a.js', edits: [{ find: 'one', replace: 'x' }] }).error).toContain('2 times');
    expect(made({ path: 'a.js', edits: [{ find: 'three', replace: 'x' }] }).error).toContain('0 times');
  });
  test('a file with Windows line ends keeps them', () => {
    const s = { ...state, texts: new Map([['w.js', 'a\r\nb\r\nc\r\n']]) };
    expect(changedFiles([{ path: 'w.js', edits: [{ find: 'a\nb', replace: 'x\ny\nz' }] }], s).files[0].content).toBe('x\r\ny\r\nz\r\nc\r\n');
  });
  test('with a list that is not whole, a new file is looked for first', () => {
    const s = { ...state, incomplete: true };
    expect(changedFiles([{ path: 'new.js', content: 'x' }], s).error).toContain('read new.js first');
    expect(changedFiles([{ path: 'new.js', content: 'x' }], { ...s, missing: new Set(['new.js']) }).files).toHaveLength(1);
  });
  test('a file that was not read, or not whole, is never written over', () => {
    expect(made({ path: 'b.js', content: 'x' }).error).toContain('Read b.js');
    expect(made({ path: 'long.js', content: 'x' }).error).toContain('did not see all of it');
    expect(made({ path: 'new.js', content: 'x' }, { path: 'b.js', delete: true }).files).toHaveLength(2);
    expect(made({ path: 'new.js', content: 'x' }, { path: 'new.js', content: 'y' }).error).toContain('twice');
    expect(made().error).toBeTruthy();
  });
  test('a reply is one action, or words', () => {
    expect(parseRepoAction('```json\n{"read": "a.js"}\n```')).toEqual({ type: 'read', paths: ['a.js'], from: 1 });
    expect(parseRepoAction('Plain words.')).toEqual({ type: 'say', text: 'Plain words.' });
    expect(parseRepoAction('Here it is: {"say": "Done {x}"} and more')).toEqual({ type: 'say', text: 'Done {x}' });
    expect(parseRepoAction('{"read": ["a"]}\n{"say": "b"}')).toMatchObject({ type: 'read' });
    expect(parseRepoAction('Use {"a": 1} in the file.').text).toContain('Use {');
    expect(parseRepoAction('{"run": "ls"}').type).toBe('bad');
    expect(parseRepoAction('').type).toBe('bad');
  });
});

describe('the name of a repository', () => {
  test('is owner/name and nothing else, on the page and on the server', () => {
    for (const f of [repoOf, pageRepoOf]) {
      expect(f('ann/my.shop-1')).toBe('ann/my.shop-1');
      for (const bad of ['ann', 'ann/a/b', 'ann/..', 'ann/.', 'https://github.com/ann/a', 'ann/a\n', 'a_b/c', null, { toString: () => 'ann/a' }]) expect(f(bad)).toBe('');
    }
  });
});

describe('the card', () => {
  const whole = { repo: REPO, branch: 'flisk/x', into: 'main', title: 'T', files: [{ path: 'a', status: 'changed', added: 1, removed: 0, patch: `+${'x'.repeat(5000)}` }] };
  test('nothing of the lines is cut, and what is not whole has no preview', () => {
    expect(previewOf(whole).files[0].patch).toHaveLength(5001);
    for (const over of [{ repo: '' }, { files: [] }, { files: [{ path: 'a', status: 'renamed' }] }, { into: undefined }, { files: [{ path: 'a', status: 'changed', patch: null }] }]) expect(previewOf({ ...whole, ...over })).toBeNull();
    const p = pendingOf({ status: 202, body: { pending: { id: 'a', connector: 'github', action: 'save_change', args: { files: ['secret text'] } } } });
    expect(p).toMatchObject({ code: true, preview: null, args: {} });
  });
  const press = (status, body) => approvePending('p', async () => Response.json(body, { status }), { code: true });
  test('says what really happened', async () => {
    expect(await press(200, { result: { data: { pullRequest: { url: 'https://github.com/ann/shop/pull/7' } } } })).toMatchObject({ ok: true, url: 'https://github.com/ann/shop/pull/7' });
    expect(await press(200, { result: { data: { pullRequest: null, openPullRequestAt: 'https://github.com/ann/shop/compare/main...x' } } })).toMatchObject({ ok: true, url: 'https://github.com/ann/shop/compare/main...x' });
    expect((await press(200, { result: { data: { pullRequest: { url: 'https://evil.test/' } } } })).url).toBeUndefined();
    expect(await press(410, {})).toMatchObject({ ok: false, again: true });
    // The save may have happened: no second press, and no "failed".
    for (const r of [await press(502, {}), await approvePending('p', async () => { throw new Error('gone'); }, { code: true })]) { expect(r.retry).toBeUndefined(); expect(r.text).toContain('not known'); }
    expect((await refusePending('p', async () => Response.json({ refused: true }))).text).toContain('Nothing changed');
  });
});

describe('what was said about a repository', () => {
  test('goes only to messages about the same repository', () => {
    const msgs = [{ role: 'user', content: 'a', repo: REPO }, { role: 'assistant', content: 'b', repo: REPO }, { role: 'user', content: 'c' }];
    expect(serverMsgs(msgs).map((m) => m.content)).toEqual(['c']);
    expect(serverMsgs(msgs, { repo: 'ann/other' }).map((m) => m.content)).toEqual(['c']);
    expect(serverMsgs(msgs, { repo: REPO })).toHaveLength(3);
    expect(loginMessages(msgs, 'd').map((m) => m.content)).toEqual(['c', 'd']);
  });
});

describe('the server', () => {
  const env = { ...REPO_ENV, SESSION_SECRET: 's', PUBLIC_ORIGIN: 'https://chat.test' };
  const post = async (path, body, { over = {}, login = 'ann', headers = {}, github = fakeGithub() } = {}) => {
    const e = { ...env, ...over };
    const cookie = (await makeSession(e, login)).split(';')[0];
    return { github, res: await handle(new Request(`https://chat.test${path}`, { method: 'POST', headers: { cookie, origin: 'https://chat.test', 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }), e, { fetchImpl: github.fetchImpl }) };
  };
  test('is off without the switch, for a name that is no repository, and from another site', async () => {
    expect([undefined, '0', '1', '2', '3', 'yes'].map((v) => repoLevel({ REPO_CODING: v }))).toEqual([0, 0, 1, 2, 0, 0]);
    for (const level of ['0', '1']) expect((await post('/api/run', { task: 'x', repo: REPO }, { over: { REPO_CODING: level } })).res.status).toBe(404);
    expect((await post('/api/run', { task: 'x', repo: '../x' })).res.status).toBe(400);
    expect((await post('/api/connectors/pending/abc/refuse', {}, { headers: { origin: 'https://evil.test' } })).res.status).toBe(403);
  });
  test('one account can have it while everybody else has not: by the number in the signed session, never by a name or a request', async () => {
    const one = { REPO_CODING: '0', REPO_CODING_FOR: '7, 24' }, ask = { task: 'x', repo: REPO, id: 7, login: 'ann', REPO_CODING_FOR: '1' };
    const level = (person, over = one) => repoLevel(over, person);
    expect([{ login: 'ann', id: 7 }, { login: 'new-name', id: 24 }].map((p) => level(p))).toEqual([2, 2]);
    expect([undefined, null, {}, { login: 'ann' }, { login: '7' }, { login: 'ann', id: '7' }, { login: 'ann', id: 1 }, { login: 'ann', id: 72 }, { login: 'ann', id: 0 }, { login: 'ann', id: NaN }].map((p) => level(p))).toEqual(Array(10).fill(0));
    for (const list of [undefined, '', ' ', ',', '*', 'ann']) expect(level({ login: 'ann', id: 7 }, { REPO_CODING: '0', REPO_CODING_FOR: list })).toBe(0);
    expect(level({ login: 'ann', id: 1 }, { REPO_CODING: '2', REPO_CODING_FOR: '7' })).toBe(2);
    const e = { ...env, ...one }, at = 'https://chat.test';
    const send = async (cookie, path = '/api/run', headers = {}) => {
      const github = fakeGithub();
      const get = path !== '/api/run';
      const res = await handle(new Request(`${at}${path}`, { method: get ? 'GET' : 'POST', headers: { ...(cookie ? { cookie } : {}), origin: at, 'content-type': 'application/json', ...headers }, ...(get ? {} : { body: JSON.stringify(ask) }) }), e, { fetchImpl: github.fetchImpl });
      return { res, github };
    };
    const of = async (id, name = 'ann') => (await makeSession(e, name, Date.now(), id)).split(';')[0];
    const mine = await of(7), other = await of(1), guest = await of(1, 'anon-0123456789abcdef');
    expect((await send(mine)).res.status).not.toBe(404);
    // Another number under the same name, a guest, nobody, a header that claims it, and a session signed with another secret.
    const forged = (await makeSession({ ...e, SESSION_SECRET: 'not ours' }, 'ann', Date.now(), 7)).split(';')[0];
    for (const [cookie, headers] of [[other], [guest], [''], [other, { 'x-github-id': '7', 'x-login': 'ann' }], [forged]]) {
      const { res, github } = await send(cookie, '/api/run', headers);
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(github.calls).toEqual([]);
    }
    for (const [cookie, want] of [[mine, 2], [other, 0], [guest, 0], ['', 0], [forged, 0]]) expect(await (await send(cookie, '/embed')).res.text()).toContain(`"repoLevel":${want}`);
    // Signing out ends the GitHub connection of the one who has it, and of nobody else.
    for (const [cookie, n] of [[mine, 1], [other, 0]]) expect((await send(cookie, '/auth/signout')).github.calls.filter((c) => c.path === '/api/revoke' && c.connector === 'github').length).toBe(n);
  });
  test('"Do not save" ends the change with the scope of a yes, and it cannot be saved afterwards', async () => {
    const github = fakeGithub();
    github.waiting.set('abc', { files: [] });
    const { res } = await post('/api/connectors/pending/abc/refuse', {}, { github });
    expect(await res.json()).toEqual({ refused: true });
    expect(github.calls.at(-1)).toMatchObject({ login: 'ann', scopes: ['approve'], path: '/api/pending/abc/refuse' });
    expect((await approve(REPO_ENV, 'ann', 'abc', github.fetchImpl)).status).toBe(410);
    expect(github.saved).toEqual([]);
  });
  test('signing out ends the GitHub connection, for chat only, and only when the switch is on', async () => {
    for (const [level, ended] of [['2', [['github', 'app']]], ['0', []]]) {
      const e = { ...env, REPO_CODING: level }, github = fakeGithub();
      const cookie = (await makeSession(e, 'ann')).split(';')[0];
      const res = await handle(new Request('https://chat.test/auth/signout', { headers: { cookie } }), e, { fetchImpl: github.fetchImpl });
      expect(res.status).toBe(303);
      expect(github.calls.filter((c) => c.path === '/api/revoke').map((c) => [c.connector, c.only])).toEqual(ended);
    }
  });
});
