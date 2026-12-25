// The Copy buttons of /classic say that the text was copied, or that the browser refused.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/page.js', import.meta.url), 'utf8');
const body = source.match(/function copyBy\(b,text,label\)\{[\s\S]*?else no\(\);\}/)[0];
const copyBy = (clipboard) => new Function('T', 'setTimeout', 'navigator', `${body}; return copyBy;`)((x) => x, (fn) => { copyBy.back = fn; }, { clipboard });

test.each([
  ['copied', { writeText: async () => {} }, 'Copied'],
  ['refused', { writeText: async () => { throw new Error('no'); } }, 'Could not copy. Select the text and press Ctrl or ⌘ + C.'],
  ['no clipboard', undefined, 'Could not copy. Select the text and press Ctrl or ⌘ + C.'],
])('%s', async (_, clipboard, said) => {
  const button = { textContent: 'Copy link' };
  copyBy(clipboard)(button, 'x', 'Copy link');
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  expect(button.textContent).toBe(said);
  copyBy.back();
  expect(button.textContent).toBe('Copy link');
});

test('every Copy button of the page goes through it', () => {
  expect(source.match(/clipboard\.writeText/g)).toHaveLength(1);
});
