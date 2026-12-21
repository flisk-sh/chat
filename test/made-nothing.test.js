import { describe, expect, test } from 'bun:test';
import { madeNothing } from '../src/limits.js';

describe('madeNothing: a failed run that built nothing gives its free task back', () => {
  test('ran out of steps with no step at all', () => expect(madeNothing({ error: 'I ran out of steps (8)', steps: [] })).toBe(true));
  test('every step failed', () => expect(madeNothing({ error: 'x', steps: [{ action: { type: 'write' }, error: 'bad' }] })).toBe(true));
  test('a file was written: keeps the count', () => expect(madeNothing({ error: 'I ran out of steps (8)', steps: [{ action: { type: 'write' } }] })).toBe(false));
  test('no error: keeps the count', () => expect(madeNothing({ steps: [] })).toBe(false));
  test('no result: keeps the count', () => expect(madeNothing(null)).toBe(false));
});
