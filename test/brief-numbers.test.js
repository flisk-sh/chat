import { test, expect } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// docs/brief.json is written by docs/bench/brief.mjs and read as the product brief numbers. The "how" row is the count of
// test files on the day it was measured. It may be a little behind: when it had to match exactly, two pull requests that each
// added a test file wrote the same count, both passed, and main was red once both had merged (#1164 and #1165).
const root = join(import.meta.dir, '..');
const brief = JSON.parse(readFileSync(join(root, 'docs/brief.json'), 'utf8'));
const testFiles = readdirSync(join(root, 'test')).filter((f) => f.endsWith('.test.js')).length;

test('the brief test-file count is within 10% of the test directory (else run: node docs/bench/brief.mjs)', () => {
  expect(brief.how.unit).toBe('test files');
  expect(Math.abs(brief.how.value - testFiles)).toBeLessThanOrEqual(testFiles * 0.1);
});

test('every brief row carries a numeric value, unit and source', () => {
  for (const k of ['what', 'who', 'why', 'how', 'where', 'when']) {
    expect(typeof brief[k].value).toBe('number');
    expect(Number.isFinite(brief[k].value)).toBe(true);
    expect(typeof brief[k].unit).toBe('string');
    expect(typeof brief[k].source).toBe('string');
  }
});

test('visitor rows are dated by when the analytics file was read, not when the brief was generated', () => {
  const analytics = JSON.parse(readFileSync(join(root, 'docs/analytics-30d.json'), 'utf8'));
  for (const k of ['what', 'who', 'why', 'where', 'when']) {
    expect(brief[k].source).toBe('docs/analytics-30d.json');
    expect(brief[k].measuredAt).toBe(analytics.readOn);
  }
});
