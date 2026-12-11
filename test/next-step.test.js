import { test, expect } from 'bun:test';
import { pastQuestions, completions } from '../web/src/next-step.js';

const chats = [
  { id: 'a', at: 100, msgs: [{ role: 'user', content: 'how to cook rice' }, { role: 'assistant', content: 'Rinse it.' }] },
  { id: 'b', at: 200, msgs: [
    { role: 'user', content: 'how to cook pasta\nwith salt' },
    { role: 'user', content: 'How To Cook Rice' },   // same question as before, different case: listed once
    { role: 'user', content: '   ' },
  ] },
];

test('past questions: the person\'s own lines, newest chat first, each once, first line only', () => {
  expect(pastQuestions(chats)).toEqual(['how to cook pasta', 'How To Cook Rice']);
  expect(pastQuestions(undefined)).toEqual([]);
});

test('completions: the questions the typed text starts, most recent first', () => {
  const qs = pastQuestions(chats);
  expect(completions('how to c', qs)).toEqual(['how to cook pasta', 'How To Cook Rice']);
  expect(completions('HOW TO COOK R', qs)).toEqual(['How To Cook Rice']);
});

test('completions: nothing for an empty box, a slash command, a line break, or an exact match', () => {
  const qs = pastQuestions(chats);
  expect(completions('', qs)).toEqual([]);
  expect(completions('   ', qs)).toEqual([]);
  expect(completions('/fast ', ['/fast something'])).toEqual([]);
  expect(completions('how to\ncook', qs)).toEqual([]);
  expect(completions('how to cook rice', ['how to cook rice'])).toEqual([]);
});

test('completions: at most three', () => {
  const qs = ['q one', 'q two', 'q three', 'q four'];
  expect(completions('q', qs)).toEqual(['q one', 'q two', 'q three']);
  expect(completions('q', qs, 1)).toEqual(['q one']);
});
