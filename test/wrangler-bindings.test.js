// A name that is both a binding and a variable stops the deploy, and only the deploy said so (2026-12-31, HOMEWORK).
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

test('every binding and variable of the Worker has its own name', () => {
  const toml = Bun.TOML.parse(readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8'));
  const names = [];
  const walk = (v) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) {
      if (k === 'binding' || (k === 'name' && x === v.name && v.class_name)) names.push(x);
      else if (k === 'vars') names.push(...Object.keys(x));
      else walk(x);
    }
  };
  walk({ ...toml, env: undefined });
  expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
});
