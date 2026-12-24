import { expect } from 'bun:test';

// Runs f on a hostile text: one that took seconds before its pattern was fixed. The limit is far above what it takes now (about 1 ms),
// so a busy machine does not fail the test, and far below what the old pattern took.
export function cheap(f, ms = 150) {
  const t0 = performance.now();
  const out = f();
  expect(performance.now() - t0).toBeLessThan(ms);
  return out;
}
