// #347 guard: every field a stream event puts on the turn (newTurn and applyEv in web/src/events.js) is read by the page.
// A new event type that is parsed into the turn but never shown then fails here, instead of being dropped without a word.
import { expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import { newTurn } from '../web/src/events.js';

const dir = new URL('../web/src/', import.meta.url);
const events = readFileSync(new URL('events.js', dir), 'utf8');
// The page: every component and helper in web/src. events.js counts too, for helpers such as shownText and the step rows.
const page = readdirSync(dir).filter((f) => /\.(jsx?|mjs)$/.test(f)).map((f) => readFileSync(new URL(f, dir), 'utf8')).join('\n');

// Kept on the turn on purpose, and not drawn from it. Each line says why; a field leaves this list once the page reads it.
const NOT_DRAWN = {
  task: 'the prompt is drawn from the turn wrapper (x.task), the copy on t is for the stream state only',
  model: 'the model is shown as its own "Answered by" step row',
  podStarted: 'known gap (#347): /classic draws a start-up progress bar from it, the new page does not yet',
};

// The top-level keys of every `{ ...t, key: ... }` and `{ ...step(...), key: ... }` object in events.js. Nested objects
// (an output row, an error) are skipped by counting brackets, so only fields of the turn itself are listed.
function turnFields() {
  const keys = new Set(Object.keys(newTurn('')));
  for (const m of events.matchAll(/\{\s*\.\.\.(?:t|step\()/g)) {
    let depth = 0, i = m.index, key = '', atKey = false;
    for (; i < events.length; i++) {
      const c = events[i];
      if ('{[('.includes(c)) { depth++; if (depth === 1 && c === '{') atKey = false; continue; }
      if ('}])'.includes(c)) { if (--depth === 0) break; continue; }
      if (depth !== 1) continue;
      if (c === ',') { atKey = true; key = ''; continue; }
      if (atKey && /\w/.test(c)) key += c;
      else if (atKey && c === ':' && key) { keys.add(key); atKey = false; }
      else if (atKey && !/\s/.test(c)) atKey = false;
    }
  }
  return [...keys].sort();
}

const isRead = (k) => new RegExp('\\bt\\??\\.' + k + '\\b(?!\\s*[:=][^=])').test(page);

test('every field an event sets on the turn is read by the page, or listed with its reason', () => {
  const fields = turnFields();
  expect(fields.length).toBeGreaterThan(15);
  expect(fields.filter((k) => !isRead(k) && !(k in NOT_DRAWN))).toEqual([]);
});

test('the not-drawn list holds only real turn fields that are still unread', () => {
  const fields = turnFields();
  for (const k of Object.keys(NOT_DRAWN)) {
    expect(fields).toContain(k);
    expect(isRead(k)).toBe(false);
  }
});
