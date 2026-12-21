import {test, expect} from 'bun:test';
import {markOwned} from '../web/src/owned.js';
import {saveChats} from '../web/src/api.js';
import {handle} from '../src/index.js';

const {createChatRunner} = await import('../web/src/App.jsx');

const asked = {role: 'user', content: 'private words'};
const said = {role: 'assistant', content: 'private answer'};
const chat = (id, ...msgs) => ({id, msgs});
const spy = () => { const sent = []; return {sent, flisk: (...args) => sent.push(args)}; };

test('a chat that gets its first answer sends "owned" once, with the event name and nothing else', () => {
  const {sent, flisk} = spy();
  expect(markOwned([], [chat('a', asked, said)], flisk)).toBe(1);
  expect(sent).toEqual([['owned']]);
  // Saved again with more words: the same chat, not a new one.
  expect(markOwned([chat('a', asked, said)], [chat('a', asked, said, asked, said)], flisk)).toBe(0);
  expect(sent).toHaveLength(1);
});

test('a question with no answer is not owned yet; its first answer or published page is', () => {
  const {sent, flisk} = spy();
  expect(markOwned([], [chat('a', asked)], flisk)).toBe(0);
  expect(markOwned([chat('a', asked)], [chat('a', asked, said)], flisk)).toBe(1);
  expect(markOwned([], [chat('b', {...asked, publishedPage: 'https://chat.flisk.si/s/0123456789abcdef'})], flisk)).toBe(1);
  expect(sent).toHaveLength(2);
});

test('a missing or throwing a.js never stops a task', () => {
  expect(() => markOwned([], [chat('a', said)], undefined)).not.toThrow();
  expect(() => markOwned([], [chat('a', said)], () => { throw new Error('blocked'); })).not.toThrow();
});

test('saveChats says whether the list was really written', () => {
  const before = globalThis.localStorage;
  try {
    globalThis.localStorage = {setItem() {}};
    expect(saveChats([])).toBe(true);
    globalThis.localStorage = {setItem() { throw new Error('QuotaExceededError'); }};
    expect(saveChats([])).toBe(false);
  } finally {
    globalThis.localStorage = before;
  }
});

const runnerWith = (saves) => {
  let store = [];
  const {sent, flisk} = spy();
  const hist = {current: []};
  const runner = createChatRunner({
    hist, memo: {current: {text: '', n: 0}}, chatIdRef: {current: 'c1'}, ctl: {current: null},
    setChats() {},
    loadChats: () => store, saveChats: (all) => { if (saves) store = all; return saves; },
    markOwned: (before, after) => markOwned(before, after, flisk),
  });
  return {runner, hist, sent};
};

test('the runner sends "owned" only after the history was written, once per chat', () => {
  const ok = runnerWith(true);
  ok.hist.current = [asked, said];
  ok.runner.persist('c1');
  ok.runner.persist('c1');
  expect(ok.sent).toEqual([['owned']]);

  const full = runnerWith(false);
  full.hist.current = [asked, said];
  full.runner.persist('c1');
  expect(full.sent).toEqual([]);
});

// /classic keeps its own history code inside the served page: run exactly those lines.
test('/classic sends "owned" once for a new saved chat, and not when the save fails', async () => {
  const env = {SESSION_SECRET: 's'.repeat(32)};
  const html = await (await handle(new Request('https://chat.flisk.si/classic'), env)).text();
  const code = html.slice(html.indexOf("const KEY='chat_history_v1'"), html.indexOf('function drawHist()'));
  const run = (full) => {
    const store = {};
    const sent = [];
    const localStorage = {getItem: (k) => store[k] ?? null, setItem: (k, v) => { if (full) throw new Error('full'); store[k] = v; }};
    const history = [];
    const save = new Function('localStorage', 'history', 'window', 'drawHist', `let memo='',memoN=0;${code};return saveChat;`)(
      localStorage, history, {flisk: (...args) => sent.push(args)}, () => {});
    history.push(asked); save();
    const early = sent.length;
    history.push(said); save();
    history.push(asked); history.push(said); save();
    // "Try again" drops the answers, saves the chat without one, then a new answer arrives.
    history.splice(1); save();
    history.push(said); save();
    return {early, sent};
  };
  expect(run(false)).toEqual({early: 0, sent: [['owned']]});
  expect(run(true).sent).toEqual([]);
});
