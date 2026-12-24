import { expect, test } from 'bun:test';
import { trimSlashes } from '../src/trim-slashes.js';
import worker from '../src/index.js';

test('slashes at the end go, all others stay', () => {
  for (const [a, b] of [['/uk/', '/uk'], ['/uk', '/uk'], ['/a//b//', '/a//b'], ['/', ''], ['///', ''], ['', ''], [undefined, '']]) expect([a, trimSlashes(a)]).toEqual([a, b]);
});

test('an address of thousands of slashes costs next to nothing', async () => {
  const long = '/'.repeat(200_000) + 'x';
  const t0 = performance.now();
  expect(trimSlashes(long)).toBe(long);
  expect(performance.now() - t0).toBeLessThan(100);
  const res = await worker.fetch(new Request(`https://chat.flisk.si${'/'.repeat(12_000)}x`), {}, { waitUntil() {} });
  expect(res.status).toBeLessThan(500);
});
