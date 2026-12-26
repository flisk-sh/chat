// SegmentedControl writes its own aria-label from `label`, so an aria-label given to it is lost and a screen reader hears
// a radio group with no name (#591).
import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';

test('every choice in a row has a name for a screen reader', () => {
  const dir = new URL('../web/src/', import.meta.url);
  let found = 0;
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.jsx'))) {
    for (const [tag] of readFileSync(new URL(file, dir), 'utf8').matchAll(/<SegmentedControl\s.*/g)) {
      found++;
      expect(`${file}: ${tag}`).toMatch(/\slabel="[^"]+"/);
    }
  }
  expect(found).toBeGreaterThan(3);
});
