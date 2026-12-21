// #671: a page whose script does not parse is sent back to the model, and if it still is published it is never badged Live.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { runTask, scriptSyntaxError } from '../src/loop.js';
import { applyEv, newTurn } from '../web/src/events.js';

// The shape from the issue: the text \n between statements instead of line breaks.
const BROKEN = '<button id="b">0</button><script>let n = 0;\\nb.onclick = () => { b.textContent = ++n; };</script>';
const GOOD = '<button id="b">0</button><script>let n = 0;\nb.onclick = () => { b.textContent = ++n; };</script>';

test('only scripts that do not parse are reported, with the script and line', async () => {
  expect(await scriptSyntaxError(BROKEN)).toStartWith('script 1, line 1:');
  expect(await scriptSyntaxError(`${GOOD}<script>\nconst a = ;</script>`)).toStartWith('script 2, line 2:');
  expect(await scriptSyntaxError(GOOD)).toBe('');
  expect(await scriptSyntaxError('<script type="module">import x from "data:,"; await x;</script>')).toBe('');
  expect(await scriptSyntaxError('<script type="application/json">{"a":1}</script><script type="text/template">{{x}}</script><script src="a.js"></script>')).toBe('');
  expect(await scriptSyntaxError('<script><!--\nalert(1 < 2 && "</p>");\n//--></script>')).toBe('');
  expect(await scriptSyntaxError('<script>const a = x?.y ?? 1; a ||= 2; class C { #p = 1; static { } }</script>')).toBe('');
});

async function publishRun(replies) {
  const files = {};
  const events = [];
  const published = [];
  const seen = [];
  const computer = {
    start: async () => ({ status: 201, data: { id: 'p1', provider: 'upstash' } }),
    stop: async () => ({ status: 200, data: {} }),
    run: async () => ({ status: 200, data: { exitCode: 0, stdout: '', stderr: '' } }),
    write: async (id, path, content) => ((files[path] = content), { status: 200, data: {} }),
    read: async (id, path) => (path in files ? { status: 200, data: { content: files[path], encoding: 'utf8' } } : { error: 'no such file' }),
  };
  await runTask({
    task: 'make a click counter page', computer, origin: 'https://chat.test', emit: (e) => events.push(e),
    publish: async (html) => (published.push(html), { url: `https://chat.test/s/${published.length}` }),
    model: async (messages) => { seen.push(messages.at(-1).content); return { text: replies.shift() || '{"say":"Done."}' }; },
  });
  return { events, published, seen, turn: events.reduce(applyEv, newTurn('x')) };
}
const write = (html) => JSON.stringify({ write: { path: '~/a/index.html', content: html } });
const publish = JSON.stringify({ publish: '~/a/index.html' });
// Not a double-escaped file, which the write step already repairs: a plain mistake.
const TYPO = '<p>x</p><script>const a = ;</script>';

test('the model gets the error back and the fixed page is published, badged as working', async () => {
  const r = await publishRun([write(TYPO), publish, write(GOOD), publish]);
  expect(r.published).toHaveLength(1);
  expect(r.seen.join('\n')).toContain('JavaScript does not parse');
  expect(r.turn).toMatchObject({ link: 'https://chat.test/s/1', linkError: '' });
});

test('after two refusals the page is published and marked, and the model is told not to say it works', async () => {
  const r = await publishRun([write(TYPO), publish, publish, publish]);
  expect(r.published).toHaveLength(1);
  expect(r.turn.link).toBe('https://chat.test/s/1');
  expect(r.turn.linkError).toStartWith('script 1, line 1:');
  expect(r.seen.join('\n')).toContain('do not say it works');
});

test('a later good publish clears the mark', () => {
  let t = applyEv(newTurn('x'), { type: 'output', published: 'https://chat.test/s/1', scriptError: 'script 1, line 1: bad' });
  t = applyEv(t, { type: 'output', stdout: 'ok' });
  expect(t.linkError).toBe('script 1, line 1: bad');
  t = applyEv(t, { type: 'output', published: 'https://chat.test/s/2' });
  expect(t.linkError).toBe('');
  expect(readFileSync(new URL('../web/src/App.jsx', import.meta.url), 'utf8')).toContain("t.linkError ? 'Script error' : shop ? 'Shop' : 'Live'");
});

test('a broken page published when the steps run out is marked too', async () => {
  const r = await publishRun([write(TYPO), ...Array.from({ length: 7 }, () => '{"run":"ls"}')]);
  expect(r.published).toHaveLength(1);
  expect(r.turn.linkError).toStartWith('script 1, line 1:');
});
