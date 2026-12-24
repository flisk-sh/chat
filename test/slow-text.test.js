// Texts built to be slow, given to every step a reply and an old message of the chat go through. A free Worker has about 10 ms.
import { describe, expect, test } from 'bun:test';
import { cleanHistory, guardAnswer, inlineLocal, parseAction, salvageSay } from '../src/loop.js';
import { plainAnswer, uiToText } from '../src/openui-text.js';
import { cleanPatch } from '../src/openui-fix.js';
import { uiTier } from '../src/openui-prompt.js';
import { sayStreamer } from '../src/say-stream.js';
import { postable } from '../src/answer.js';
import { cheap } from './cheap.js';

const N = 100_000;
const run = (part, n = N) => part.repeat(n / part.length);

describe('a "say" that was cut off', () => {
  test('its words come out without what closes it', () => {
    for (const [body, words] of [
      ['Hi', 'Hi'], ['Hi"}', 'Hi'], ['Hi" } \n', 'Hi'], ['Hi"', 'Hi'], ['Hi }', 'Hi'],
      ['Hi"}\n```', 'Hi'], ['Hi"}\n```\n', 'Hi'], ['Hi```', 'Hi'],
      ['He said "Hi""}', 'He said "Hi"'], ['{a}}', '{a}'], ['Hi"} there', 'Hi"} there'], ['a  b  ', 'a  b'],
    ]) expect([body, salvageSay(`{"say": "${body}`).text]).toEqual([body, words]);
    expect(salvageSay('{"say": " "} ').type).toBe('bad');
  });
  test('a long run of spaces in it costs next to nothing, in a new reply and in an old message', () => {
    const body = `a${run(' ')}b`;
    expect(cheap(() => parseAction(`{"say": "${body}`))).toMatchObject({ type: 'say', text: body });
    expect(cheap(() => cleanHistory([{ role: 'assistant', content: `{"say": "${body}` }]))[0].content).toBe(body.slice(0, 1500));
    for (const end of ['``` ', '} }', '" "x']) cheap(() => salvageSay(`{"say": "a${run(' ')}${end}${run(' ')}x`));
  });
});

describe('tool tags in a reply', () => {
  test('closed ones go, what never closes stays', () => {
    for (const [text, left] of [
      ['a <invoke name="x">b</invoke> c', 'a b c'],
      ['a <|DSML|>x<|/DSML|> b', 'a  b'],
      ['a <|DSML|>x<|/DSML|> b <|DSML|>y', 'a  b y'],
      ['a <|tool|> b <invoke', 'a  b <invoke'],
      ['a <invoke <|DSML|>b<|/DSML|>', 'a b'],
      ['1 < 2 and <b>3</b>', '1 < 2 and <b>3</b>'],
    ]) expect([text, guardAnswer(text).text]).toEqual([text, left]);
  });
  test('thousands that never close cost next to nothing', () => {
    for (const part of ['<invoke ', '</parameter', '<|DSML|>', '<|a', '<tool_call']) {
      cheap(() => guardAnswer(run(part)));
      cheap(() => guardAnswer(`<|DSML|><|/DSML|>${run(part)}`));
      cheap(() => parseAction(run(part)));
    }
  });
});

describe('links as words', () => {
  test('a link becomes its words, brackets that are no link stay', () => {
    for (const [text, words] of [
      ['See [the lake](https://x.si) now', 'See the lake now'],
      ['[a](b)[c](d)', 'ac'], ['[a] (b) [c]', '[a] (b) [c]'], ['[a [b](c)', 'a [b'], ['[a](b', '[a](b'], ['a [b', 'a [b'], ['[](x) y', '[](x) y'],
    ]) expect([text, postable(text)]).toEqual([text, words]);
    expect(uiToText('root = TextContent("![Lake](a.png) and [](x) and [a")')).toBe('Lake and and [a');
  });
  test('brackets that are never a link cost next to nothing', () => {
    for (const part of ['[', '[a](', '[a]', '![', '[]']) {
      cheap(() => postable(run(part)));
      cheap(() => uiToText(`root = TextContent("${run(part)}")`));
    }
  });
});

describe('interface programs', () => {
  test('a statement is found on any line, behind spaces and empty lines', () => {
    for (const [reply, patch] of [
      ['```openui-lang\n\n\n  root = Stack([])\n```', 'root = Stack([])'],
      ['```openui-lang\n// note\n\t$a = 1\n```', '// note\n\t$a = 1'],
      ['```openui-lang\njust words\n```', ''],
      ['Here:\n x = 1\ny = 2', 'x = 1\ny = 2'],
    ]) expect([reply, cleanPatch(reply)]).toEqual([reply, patch]);
    expect(uiTier({ current: 'a = 1\n\n   root = Stack ([a])' })).toBe('dashboard');
    expect(uiTier({ current: 'a = 1\nb root = Stack([a])' })).toBe('full');
  });
  test('empty lines cost next to nothing', () => {
    expect(cheap(() => uiTier({ current: `x${run('\n')}x` }))).toBe('full');
    expect(cheap(() => cleanPatch(`\`\`\`openui-lang\nx${run('\n', 19_000)}x\n\`\`\``), 60)).toBe('');
  });
  test('a program that is still being written is shown without the line that may close it', () => {
    const shown = (...tokens) => { let out = ''; const s = sayStreamer((e) => { out += e.text; }); for (const t of tokens) s(t); return out; };
    const open = '```openui-lang\n';
    expect(shown(`${open}a = 1\n`, '``')).toBe(`${open}a = 1`);
    expect(shown(`${open}a = 1\n  \`\`\` `, '\n')).toBe(`${open}a = 1\n\`\`\``);
    expect(shown(`${open}a = 1\n  `, 'b = 2 ')).toBe(`${open}a = 1\n  b = 2`);
    for (const part of [' ', '\n', '\t\n', '\n`']) for (const before of ['x', 'x\n']) cheap(() => shown(`${open}${before}${run(part)}x`));
  });
});

test('a file a page links is read without what follows ? or #, and a long address costs next to nothing', async () => {
  const asked = [];
  const read = async (p) => { asked.push(p); return { data: { encoding: 'utf8', content: 'b{}' } }; };
  await inlineLocal('<link rel="stylesheet" href="./a.css?v=1#x"><link rel="stylesheet" href="b.css">', 'site/index.html', read);
  expect(asked).toEqual(['site/a.css', 'site/b.css']);
  const t0 = performance.now();
  await inlineLocal(`<img src="a${run('#')}\nb"><link rel="stylesheet" href="a${run('?')}\nb">`, 'index.html', async () => ({ error: 'no' }));
  expect(performance.now() - t0).toBeLessThan(150);
});

test('an answer with links and an interface reads as its words', () => {
  expect(plainAnswer('Hi\n\n```openui-lang\nroot = TextContent("Go [there](https://x.si)")\n```')).toBe('Hi\n\nGo there');
});
