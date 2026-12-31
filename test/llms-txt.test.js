import { expect, test } from 'bun:test';
import { handle } from '../src/index.js';

const get = (path) => handle(new Request(`https://chat.flisk.si${path}`), {}, {});

test('GET /llms.txt returns 200 with text/plain content-type', async () => {
  const res = await get('/llms.txt');
  expect(res.status).toBe(200);
  expect(res.headers.get('content-type')).toMatch(/^text\/plain/);
});

test('it provides a summary and key links', async () => {
  const res = await get('/llms.txt');
  const text = await res.text();
  expect(text).toContain('# Flisk Chat');
  expect(text.split('\n')[2]).toBe('> Type a task and a computer does it.');
  expect(text.match(/^- \[/gm)?.length ?? 0).toBeGreaterThanOrEqual(8);
  for (const heading of ['Docs', 'Optional', 'Languages']) {
    expect(text).toContain(`## ${heading}\n`);
  }
  expect(text).toContain('https://chat.flisk.si/ja/');
  expect(text).toContain('/plugins/catalog.json');
  expect(text).toContain('/docs/add-a-widget.md');
  expect(text).toContain('https://inference.flisk.si/keys');
  expect(text).toContain('https://chat.flisk.si/');
  expect(text).toContain('https://github.com/flisk-sh/chat');
  expect(text).toContain('https://flisk.sh/');
  expect(text).not.toContain('for developers'); // the page is for everybody (#630)
});
