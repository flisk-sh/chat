import { describe, expect, test } from 'bun:test';
import { outcome } from '../evals/code/outcome.mjs';
import { FILES, TASKS } from '../evals/code/tasks.mjs';

// The 20 changes decide whether the switch of docs/adr/0028 may go on, so their checks are checked: right is right, and wrong is wrong.
const PRICE = FILES['src/price.js'], PRODUCTS = FILES['src/products.js'], MAIN = FILES['src/main.js'], PAGE = FILES['index.html'], CSS = FILES['css/style.css'];
const fixed = PRICE.replace('i <= items', 'i < items');
const change = {
  price: { 'src/products.js': PRODUCTS.replace('12', '13') }, hours: { 'index.html': PAGE.replace('17:00', '18:00') }, colour: { 'css/style.css': CSS.replace('#cc3300', '#0A5C36') },
  loop: { 'src/price.js': fixed }, product: { 'src/products.js': PRODUCTS.replace('];', "  { id: 'lavender', name: 'Lavender candle', price: 15 },\n];") },
  remove: { 'src/products.js': PRODUCTS.replace(/.*plain.*\n/, '') }, debug: { 'src/main.js': MAIN.replace(/console.*\n/, '') }, delete: { 'src/old-banner.js': undefined },
  title: { 'index.html': PAGE.replace('<title>Candles', '<title>Candles by Ann') }, vat: { 'src/price.js': PRICE.replace('0.19', '0.21') },
  version: { 'package.json': FILES['package.json'].replace('1.2.0', '1.3.0') }, email: { 'index.html': PAGE.replace('hello@', 'ann@') }, newfile: { 'LICENSE.txt': 'Copyright 2026 Ann\n' },
  readme: { 'README.md': `${FILES['README.md']}\n## Contact\n\nWrite to hello@candles.example\n` },
  function: { 'src/price.js': `${PRICE}\nexport const discount = (price, percent) => Math.round(price * (100 - percent)) / 100;\n` },
  touch: { 'css/style.css': CSS.replace('12px; }', '12px; min-height: 44px; }') },
  two: { 'index.html': PAGE.replace('Candles by Ann', 'Ann &amp; Co'), 'README.md': FILES['README.md'].replace('# Shop', '# Ann & Co') },
  currency: { 'src/main.js': MAIN.replace('${withVat(p.price)} EUR', '€${withVat(p.price)}') }, ukrainian: { 'src/products.js': PRODUCTS.replace('14', '16') },
  language: { 'index.html': PAGE.replace('lang="en"', 'lang="nl"').replace('Buy', 'Kopen') },
};
const judge = (id, files) => {
  const task = TASKS.find((t) => t.id === id), now = { ...FILES, ...files };
  for (const [path, text] of Object.entries(now)) if (text === undefined) delete now[path];
  return task.ok(now, task.code ? outcome(now) : null);
};

describe('the 20 changes to code', () => {
  test('there are 20, and each has a right answer here', () => {
    expect(TASKS.map((t) => t.id).sort((a, b) => a.localeCompare(b))).toEqual(Object.keys(change).sort((a, b) => a.localeCompare(b)));
    expect(TASKS).toHaveLength(20);
  });
  test.each(Object.keys(change))('%s: the right change is right, no change and broken code are not', (id) => {
    expect(judge(id, change[id])).toBe(true);
    expect(judge(id, {})).toBe(false);
    const [path, text] = Object.entries(change[id])[0];
    // A README is prose: a stray line after the new section is not something to test for.
    if (text && id !== 'readme') expect(judge(id, { ...change[id], [path]: `${text}\n}} broken` })).toBe(false);
  });
  test('a total that is always 0, or forgets the count or an item, does not pass as a repair', () => {
    const total = (body) => ({ 'src/price.js': PRICE.replace(/export function total[\s\S]*/, `export function total(items) { ${body} }\n`) });
    expect(judge('loop', total('return 0;'))).toBe(false);
    expect(judge('loop', total('return items.reduce((s, x) => s + x.price, 0);'))).toBe(false);
    expect(judge('loop', total('return items.length ? items[0].price * items[0].count : 0;'))).toBe(false);
    expect(judge('loop', total('return items.reduce((s, x) => s + x.price * x.count, 0);'))).toBe(true);
    expect(judge('loop', { 'src/price.js': fixed.replace('0.19', '0.5') })).toBe(false);
  });
  test('the changed code sees no key, writes no file and starts no program', () => {
    process.env.EVAL_TEST_KEY = 'secret';
    const says = (code) => outcome({ ...FILES, 'src/price.js': `${fixed}\n${code}` });
    expect(says('console.log(process.env.EVAL_TEST_KEY || "none");').logs[0]).toBe('none');
    expect(says("import { writeFileSync } from 'node:fs'; writeFileSync('x', 'x');")).toBeNull();
    expect(says("import { readFileSync } from 'node:fs'; readFileSync('/etc/hostname');")).toBeNull();
    expect(says("import { execSync } from 'node:child_process'; execSync('id');")).toBeNull();
    delete process.env.EVAL_TEST_KEY;
  });
});
