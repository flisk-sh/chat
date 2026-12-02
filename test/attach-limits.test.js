import {test, expect} from 'bun:test';
import {readFileSync} from 'node:fs';
import {MAX_FILES, MAX_TOTAL_BYTES, mb, planAttach, attachNotice} from '../web/src/attach.js';

const page = readFileSync(new URL('../src/page.js', import.meta.url), 'utf8');
const f = (name, size) => ({name, size});

test('the limit is 5,000,000 bytes, so the "5 MB" in the menu is true (#648)', () => {
  expect(MAX_TOTAL_BYTES).toBe(5_000_000);
  expect(MAX_FILES).toBe(3);
  expect(page).toContain('Attach files (up to 3, 5 MB in all)');
  expect(page).toContain('5e6');
});

test('sizes are shown in megabytes, rounded up, so a turned-away file never reads as the limit', () => {
  expect(mb(6_000_000)).toBe('6 MB');
  expect(mb(5_000_000)).toBe('5 MB');
  expect(mb(5_000_001)).toBe('5.1 MB');
  expect(mb(5_250_000)).toBe('5.3 MB');
  expect(mb(1_000)).toBe('0.1 MB');
});

test('a file under the limit is attached, one just over is refused by name and size', () => {
  expect(planAttach([], [f('a.bin', 4_900_000)])).toEqual({take: [f('a.bin', 4_900_000)], left: [], rejected: []});
  const r = planAttach([], [f('s6.bin', 6_000_000)]);
  expect(r.take).toEqual([]);
  expect(r.rejected).toEqual(['s6.bin is 6 MB. Files can total up to 5 MB.']);
  // 5,242,880 B used to get through under a "5 MB" label; now it is over.
  expect(planAttach([], [f('big.bin', 5_242_880)]).rejected).toEqual(['big.bin is 5.3 MB. Files can total up to 5 MB.']);
});

test('a file that takes the total over the limit says what the total would be', () => {
  const r = planAttach([f('a.bin', 3_000_000)], [f('b.bin', 2_500_000), f('c.bin', 1_000_000)]);
  expect(r.take).toEqual([f('c.bin', 1_000_000)]);
  expect(r.rejected).toEqual(['b.bin would make 5.5 MB in all. Files can total up to 5 MB.']);
});

test('the file past the third is named as left out, and the kept ones are listed (#648)', () => {
  const picked = [f('s1.bin', 1000), f('s2.bin', 1000), f('s3.bin', 1000), f('s4.bin', 1000)];
  const r = planAttach([], picked);
  expect(r.take.map((x) => x.name)).toEqual(['s1.bin', 's2.bin', 's3.bin']);
  expect(r.left).toEqual(['s4.bin']);
  expect(attachNotice({kept: ['s1.bin', 's2.bin', 's3.bin'], left: r.left, rejected: r.rejected}))
    .toBe('Attached s1.bin, s2.bin, s3.bin. Left out s4.bin (3 files at most).');
});

test('with all three slots taken, nothing is attached and every picked file is left out', () => {
  const have = [f('a', 1), f('b', 1), f('c', 1)];
  const r = planAttach(have, [f('d.bin', 1000), f('e.bin', 1000)]);
  expect(r.take).toEqual([]);
  expect(r.left).toEqual(['d.bin', 'e.bin']);
  expect(attachNotice({kept: [], left: r.left, rejected: r.rejected})).toBe('Left out d.bin, e.bin (3 files at most).');
});

test('no notice when everything fits', () => {
  const r = planAttach([f('a', 1000)], [f('b', 1000)]);
  expect(r.take).toEqual([f('b', 1000)]);
  expect(attachNotice({kept: ['b'], left: r.left, rejected: r.rejected})).toBe('');
});

test('a refused file and a left-out file are both reported together', () => {
  const picked = [f('big.bin', 6_000_000), f('ok.bin', 10), f('x.bin', 10), f('y.bin', 10)];
  const r = planAttach([], picked);
  expect(attachNotice({kept: ['ok.bin', 'x.bin'], left: r.left, rejected: r.rejected}))
    .toBe('big.bin is 6 MB. Files can total up to 5 MB. Attached ok.bin, x.bin. Left out y.bin (3 files at most).');
});

test('the classic page says the same things as the app', () => {
  expect(page).toContain("const MB=(b)=>Math.ceil(b/1e5)/10+' MB',LIM='Files can total up to 5 MB.';");
  expect(page).toContain("' is '+MB(f.size)+'. '+LIM");
  expect(page).toContain("' would make '+MB(used+f.size)+' in all. '+LIM");
  expect(page).toContain("'Attached '+kept.join(', ')+'. '");
});
