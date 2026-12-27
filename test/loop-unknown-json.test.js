import { test, expect } from 'bun:test';
import { parseAction, guardAnswer } from '../src/loop.js';
import { chatPage } from '../src/app-page.js';

const curl = '{"curl": "https://api.duckduckgo.com/?q=%D0%B2&format=json"}';

test('a bare JSON object that is no known action is sent back, never shown as the answer', () => {
  const a = parseAction(curl);
  expect(a.type).toBe('bad');
  expect(a.why).toContain('{"say"');
  expect(parseAction('{"say": "hi"}')).toEqual({ type: 'say', text: 'hi' });
  expect(parseAction('The set {a, b} has two items.').type).toBe('say');
});

test('the last guard drops a bare JSON object without words', () => {
  expect(guardAnswer(curl).empty).toBe(true);
  expect(guardAnswer('Hello {"x": 1} there').text).toBe('Hello {"x": 1} there');
});

test('the new app page carries the dictionary of its own language only', () => {
  expect(chatPage({ lang: 'uk' })).toContain('Складає твої фото');
  expect(chatPage({})).not.toContain('Складає твої фото'); // an English visit keeps the small page
  expect(chatPage({ lang: 'de' })).not.toContain('Складає твої фото');
});
