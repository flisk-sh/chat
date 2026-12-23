// The register of fallback orders (docs/adr/0013): every entry points at real code, and no file names a model behind its back.
import { expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';

const at = (p) => new URL(`../${p}`, import.meta.url);
const read = (p) => readFileSync(at(p), 'utf8');
const { orders, holes, elsewhere } = JSON.parse(read('docs/fallbacks.json'));

test('every order names a file and a word that are really in the code', () => {
  expect(orders.length).toBeGreaterThan(20);
  expect(new Set(orders.map((o) => o.id)).size).toBe(orders.length);
  for (const o of orders) {
    expect([o.id, read(o.file).includes(o.symbol)]).toEqual([o.id, true]);
    for (const extra of o.also || []) expect([o.id, extra, read(extra).length > 0]).toEqual([o.id, extra, true]);
  }
});

test('every order says what is tried, when the next one is tried, its limits, who pays and where it is decided', () => {
  for (const o of orders) {
    expect([o.id, o.order.length >= 2]).toEqual([o.id, true]);
    for (const k of ['what', 'next_when', 'limits', 'pays', 'adr']) expect([o.id, k, typeof o[k] === 'string' && o[k].length > 0]).toEqual([o.id, k, true]);
  }
  for (const h of [...holes, ...elsewhere]) expect(h.what.length > 10 && h.where.length > 3).toBe(true);
});

test('a file in src/ that names a model is in the register', () => {
  const listed = new Set(orders.flatMap((o) => [o.file, ...(o.also || [])]));
  // A Workers AI model, or a free OpenRouter model, written out in the code.
  const names = /['"`]@cf\/[\w.-]+\/[\w.-]+['"`]|['"`][\w.-]+\/[\w.-]+:free['"`]/;
  const naming = readdirSync(at('src')).filter((f) => f.endsWith('.js') && !f.includes('.generated.')).map((f) => `src/${f}`).filter((f) => names.test(read(f)));
  expect(naming.length).toBeGreaterThan(3);
  expect(naming.filter((f) => !listed.has(f))).toEqual([]);
});
