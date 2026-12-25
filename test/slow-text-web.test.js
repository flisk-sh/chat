// Texts built to be slow, in the page: a slow pattern there freezes the tab of the person who pasted the text or got the answer.
import { expect, test } from 'bun:test';
import { spokenText } from '../web/src/spoken-text.js';
import { cleanState, quoteText } from '../web/src/chat-store.js';
import { parseStudioCommand } from '../web/src/studio-commands.js';
import { cheap } from './cheap.js';

const run = (part) => part.repeat(100_000 / part.length);

test('an answer read aloud: links become words, code blocks go, brackets that are no link stay', () => {
  for (const [text, words] of [
    ['See [the lake](https://x.si) and ![a boat](b.png)', 'See the lake and a boat'],
    ['[a]() [b] (c) [d', '[a]() [b] (c) [d'],
    ['One\n\n```js\ncode\n```\n\nTwo', 'One Two'],
    ['One\r\n\r\nTwo\nThree', 'One. Two. Three'],
    ['One\n```\nnever closed', 'One. never closed'],
  ]) expect([text, spokenText(text)]).toEqual([text, words]);
  for (const part of ['\n', '\r', '\r\n', '[', '[a](', '![', '```\n']) cheap(() => spokenText(`a${run(part)}b`));
});

test('a quote: links become words, and thousands of brackets cost next to nothing', () => {
  expect(quoteText('See [the lake](https://x.si), [] and [a')).toBe('> See the lake, [] and [a\n\n');
  for (const part of ['[', '[a](', '[]', '`', '~~~', '*a', '_a ', '> ']) cheap(() => quoteText(run(part)));
});

test('a field with a secret in its name is dropped however the name is written, and a very long name costs next to nothing', () => {
  const state = { userAPIToken: 1, myCVV: 1, APIKey: 1, HTTPServer: 1, scorecard: 1, passengers: 1 };
  expect(cleanState(state)).toEqual({ HTTPServer: 1, scorecard: 1, passengers: 1 });
  cheap(() => cleanState({ [run('A')]: 1 }));
});

test('a meme caption is read with its marks, and one hidden in thousands of spaces is a message for the chat', () => {
  expect(parseStudioCommand('make a meme top: WAIT... what bottom: no!!!')).toEqual({ cmd: 'meme', top: 'WAIT... what', bottom: 'no' });
  expect(parseStudioCommand('caption this: hello?!')).toEqual({ cmd: 'meme', top: 'hello', bottom: null });
  for (const part of [' ', '.', '. ']) expect(cheap(() => parseStudioCommand(`make a meme top${run(part)}x`))).toBeNull();
});
