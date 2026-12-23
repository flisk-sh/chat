// Typed text is never thrown away: Enter while a task runs (#650), and a message refused at the free limit (#689).
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { holdEnter } from '../web/src/events.js';

globalThis.requestAnimationFrame ??= () => 0;
const { createChatRunner, keepPending } = await import('../web/src/App.jsx');

test('Enter is held while a task runs, so the composer does not empty itself', () => {
  const busy = { busy: true, value: 'second message' };
  expect(holdEnter({ key: 'Enter' }, busy)).toBe(true);
  expect(holdEnter({ key: 'Enter' }, { ...busy, busy: false })).toBe(false);
  expect(holdEnter({ key: 'Enter', shiftKey: true }, busy)).toBe(false);
  expect(holdEnter({ key: 'Enter', nativeEvent: { isComposing: true } }, busy)).toBe(false);
  expect(holdEnter({ key: 'a' }, busy)).toBe(false);
  expect(holdEnter({ key: 'Enter' }, { ...busy, value: '  ' })).toBe(false);
  expect(readFileSync(new URL('../web/src/App.jsx', import.meta.url), 'utf8')).toContain('holdEnter(e, {busy, value})) { e.preventDefault();');
});

async function refusedSend(opts, typed = '', attached = []) {
  globalThis.window ??= {}; globalThis.location ??= { origin: 'https://chat.test' };
  let turns = [], value = typed, files = attached, limit = null;
  const no = () => {};
  const apply = (v, cur) => (typeof v === 'function' ? v(cur) : v);
  const { run } = createChatRunner({
    hist: { current: [] }, memo: { current: { text: '', n: 0 } }, ctl: { current: null }, longCtl: { current: [] }, runSeq: { current: 0 }, chatIdRef: { current: 'c1' }, readerRef: { current: null },
    getState: () => ({ busy: false, mode: 'auto', turns, value, files, picked: [], sel: { id: 'free' }, startLong: no, roll: no, aiBlock: () => ({}) }),
    setTurns: (v) => { turns = apply(v, turns); }, setValue: (v) => { value = apply(v, value); }, setFiles: (v) => { files = apply(v, files); }, setLimit: (v) => { limit = v; },
    setChatId: no, setBusy: no, setPanel: no, setNavOpen: no, setNotice: no, setChats: no,
    loadChats: () => [], saveChats: no, vaultReady: null, markEngaged: no,
    runTask: async () => ({ status: 429, body: { limit: 10 } }),
  });
  await run('What is 3+3?', opts);
  return { turns, value, files, limit };
}

test('a message refused at the free limit goes back in the box with its files', async () => {
  const file = { name: 'a.txt' };
  const r = await refusedSend({ files: [file] });
  expect([r.value, r.files, r.limit.task, r.limit.files, r.turns]).toEqual(['What is 3+3?', [file], 'What is 3+3?', [file], []]);
});

test('a newer draft or a newly attached file is never mixed with the refused message', async () => {
  const old = { name: 'a.txt' }, added = { name: 'b.txt' };
  const draft = await refusedSend({ files: [old] }, 'newer draft');
  expect([draft.value, draft.files]).toEqual(['newer draft', []]);
  const attached = await refusedSend({ files: [old] }, '', [added]);
  expect([attached.value, attached.files]).toEqual(['', [added]]);
});

test('it never replaces a newer draft, and a button press puts nothing in the box', async () => {
  expect((await refusedSend({}, 'newer draft')).value).toBe('newer draft');
  expect((await refusedSend({ fromUi: true })).value).toBe('');
});

test('Start free with GitHub on the limit card keeps the refused task, so it runs after sign-in with no retyping', () => {
  const kept = {};
  const store = { setItem: (k, v) => { kept[k] = v; } };
  keepPending('What is 3+3?\u0007', [{ name: 'a.txt' }], store);
  expect(kept).toEqual({ chat_pending: 'What is 3+3?', chat_pending_files: '[{"name":"a.txt"}]' });
  const none = {};
  keepPending('', [], { setItem: (k, v) => { none[k] = v; } });
  expect(none).toEqual({});
  expect(() => keepPending('x', [], { setItem: () => { throw new Error('blocked'); } })).not.toThrow();
  const src = readFileSync(new URL('../web/src/App.jsx', import.meta.url), 'utf8');
  expect(src).toContain('href={HERO_SIGNIN} onClick={() => keepPending(task, info.files)}');
  // Back home signed in, the kept task runs once; signed out, it goes back in the box.
  expect(src).toContain("if (p && BOOT.login) run(p, {files: Array.isArray(pf) ? pf.slice(0, MAX_FILES) : []})");
});
