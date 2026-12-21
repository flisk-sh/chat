import {shopStateOf} from '../web/src/shop-store.js';
import {serverMsgs, loginMessages} from '../web/src/ai-login.js';
import {describe, expect, test} from 'bun:test';
import {newTurn} from '../web/src/events.js';
import {restoreTurns} from '../web/src/openui-chat.js';

globalThis.requestAnimationFrame ??= () => 0;
const {createChatRunner} = await import('../web/src/App.jsx');

function makeStorage(initial = {}) {
  const store = {...initial};
  return {
    store,
    loadChats: () => { try { return JSON.parse(store.chat_history_v1 || '[]'); } catch { return []; } },
    saveChats: (all) => { store.chat_history_v1 = JSON.stringify(all.slice(0, 30)); },
  };
}

function makeHarness(overrides = {}) {
  const {store, loadChats, saveChats} = makeStorage(overrides.initialStorage);
  let turns = overrides.turns || [];
  let chatId = overrides.chatId || 'c_old';
  let busy = false;
  let limit = null;
  let notice = '';
  let chats = loadChats();
  const hist = {current: overrides.initialHist ? overrides.initialHist.slice() : []};
  const memo = {current: {text: '', n: 0, busy: false}};
  const ctl = {current: null};
  const longCtl = {current: []};
  const runSeq = {current: 0};
  const chatIdRef = {current: chatId};
  const readerRef = {current: {stop: () => {}}};
  const savedCalls = [];

  const runner = createChatRunner({
    hist,
    memo,
    ctl,
    longCtl,
    runSeq,
    chatIdRef,
    readerRef,
    getState: () => ({
      busy,
      mode: 'build',
      turns,
      picked: [],
      sel: {free: true, model: 'flisk-wolf-chat'},
      startLong: () => {},
      roll: () => {},
      aiBlock: () => ({vision: false, ai: 'wolf', key: '', model: 'flisk-wolf-chat'}),
    }),
    setTurns: (fn) => { turns = typeof fn === 'function' ? fn(turns) : fn; },
    setChatId: (id) => { chatId = id; },
    setLimit: (v) => { limit = v; },
    setBusy: (v) => { busy = v; },
    setPanel: () => {},
    setNavOpen: () => {},
    setFiles: overrides.setFiles,
    setNotice: (v) => { notice = v; },
    setChats: (v) => { chats = v; },
    loadChats,
    saveChats: (all) => { savedCalls.push(all); saveChats(all); },
    vaultReady: overrides.vaultReady || Promise.resolve(),
    markEngaged: () => true,
    podOk: overrides.podOk || (() => false),
    getPod: overrides.getPod || (() => Promise.resolve(false)),
    runInBrowser: overrides.runInBrowser || (async () => ({status: 200})),
    runTask: overrides.runTask,
  });

  return {
    runner,
    store,
    loadChats,
    savedCalls,
    hist,
    ctl,
    chatIdRef,
    get busy() { return busy; },
    get chatId() { return chatId; },
    get turns() { return turns; },
    get chats() { return chats; },
    get limit() { return limit; },
    get notice() { return notice; },
  };
}

async function withBrowserGlobals(fn) {
  const hadWin = 'window' in globalThis;
  const prevWin = globalThis.window;
  const hadLoc = 'location' in globalThis;
  const prevLoc = globalThis.location;
  globalThis.window ??= {};
  globalThis.location ??= {origin: 'https://chat.test'};
  try { return await fn(); }
  finally {
    if (hadWin) globalThis.window = prevWin; else delete globalThis.window;
    if (hadLoc) globalThis.location = prevLoc; else delete globalThis.location;
  }
}

test('Stop clears busy while the tab computer is still starting', async () => {
  await withBrowserGlobals(async () => {
    const boot = Promise.withResolvers();
    const starting = Promise.withResolvers();
    let sent = 0;
    const h = makeHarness({
      podOk: () => true,
      getPod: () => { starting.resolve(); return boot.promise; },
      runTask: async () => ({status: 409}),
      runInBrowser: async () => { sent++; return {status: 200}; },
    });

    const pending = h.runner.run('pod task');
    await starting.promise;
    expect(h.busy).toBe(true);
    h.ctl.current.abort();
    expect(h.busy).toBe(false);
    expect(h.ctl.current).toBeNull();

    boot.resolve();
    await pending;
    expect(sent).toBe(0);
    expect(h.savedCalls).toEqual([]);
    expect(h.runner.saveOnLeave()).toBeNull();
  });
});

test('leaving an active chat saves an interrupted turn without duplicating it on completion', async () => {
  await withBrowserGlobals(async () => {
    const started = Promise.withResolvers();
    const done = Promise.withResolvers();
    const previous = [{role: 'user', content: 'First question'}, {role: 'assistant', content: 'First reply'}];
    const h = makeHarness({
      initialHist: previous,
      runTask: async (_payload, onEv) => {
        started.resolve();
        await done.promise;
        onEv({type: 'answer', text: 'Second reply'});
        return {status: 200};
      },
    });
    const pending = h.runner.run('Second question');
    await started.promise;

    expect(h.runner.saveOnLeave()).toBe(h.chatId);
    const saved = h.loadChats()[0].msgs;
    expect(saved).toEqual([...previous, {role: 'user', content: 'Second question', interrupted: true}]);
    const reopened = restoreTurns(saved, newTurn, () => 'u');
    expect(reopened.turns[1].t).toMatchObject({task: 'Second question', interrupted: true, answer: ''});
    expect(h.hist.current).toEqual(previous);

    done.resolve();
    await pending;
    expect(h.runner.saveOnLeave()).toBeNull();
    expect(h.loadChats()[0].msgs).toEqual([
      ...previous, {role: 'user', content: 'Second question'}, {role: 'assistant', content: 'Second reply'},
    ]);
  });
});

describe('newChat() during an in-flight run (#843)', () => {
  test('aborts run(), preserves previous saved msgs, and does not push history or persist under old chatId', async () => {
    await withBrowserGlobals(async () => {
      const savedPrev = {
        id: 'c_prev',
        at: 1000,
        title: 'Earlier chat',
        msgs: [{role: 'user', content: 'hello'}, {role: 'assistant', content: 'hi there'}],
      };
      let abortOld;
      const h = makeHarness({
        chatId: 'c_prev',
        initialHist: savedPrev.msgs,
        initialStorage: {chat_history_v1: JSON.stringify([savedPrev])},
        runTask: (_payload, onEv, signal) => new Promise((_resolve, reject) => {
          onEv({type: 'delta', text: 'partial answer'});
          abortOld = () => {
            const err = new Error('aborted');
            err.name = 'AbortError';
            reject(err);
          };
          signal.addEventListener('abort', abortOld, {once: true});
        }),
      });

      const pending = h.runner.run('slow task');
      await new Promise((r) => setTimeout(r, 0));
      expect(h.busy).toBe(true);
      expect(h.ctl.current).not.toBeNull();

      h.runner.newChat();
      await pending;

      expect(h.hist.current).toEqual([]);
      expect(h.savedCalls).toEqual([]);
      expect(h.loadChats()).toEqual([savedPrev]);
      expect(h.turns).toEqual([]);
    });
  });

  test('new chat after mid-run newChat() sends empty history and creates no phantom sidebar entry for aborted task', async () => {
    await withBrowserGlobals(async () => {
      const payloads = [];
      let call = 0;
      const h = makeHarness({
        chatId: 'c_unsaved',
        runTask: (payload, onEv, signal) => {
          payloads.push(payload);
          const n = ++call;
          if (n === 1) {
            return new Promise((_resolve, reject) => {
              onEv({type: 'delta', text: 'aborted partial'});
              signal.addEventListener('abort', () => {
                const err = new Error('aborted');
                err.name = 'AbortError';
                reject(err);
              }, {once: true});
            });
          }
          onEv({type: 'answer', text: 'fresh reply'});
          return Promise.resolve({status: 200});
        },
      });

      const first = h.runner.run('aborted first task');
      await new Promise((r) => setTimeout(r, 0));
      h.runner.newChat();
      await first;

      await h.runner.run('fresh task');

      expect(payloads).toHaveLength(2);
      expect(payloads[1].history).toEqual([]);
      const stored = h.loadChats();
      expect(stored).toHaveLength(1);
      expect(stored[0].id).toBe(h.chatIdRef.current);
      expect(stored[0].msgs).toEqual([
        {role: 'user', content: 'fresh task'},
        {role: 'assistant', content: 'fresh reply'},
      ]);
    });
  });

  test('ctl.current = null only runs when ctl.current === ac so Stop still aborts a newer task', async () => {
    await withBrowserGlobals(async () => {
      let rejectOld;
      let newSignal;
      let call = 0;
      const h = makeHarness({
        chatId: 'c_old',
        runTask: (_payload, _onEv, signal) => {
          const n = ++call;
          if (n === 1) {
            return new Promise((_resolve, reject) => {
              // Intentionally defer rejection until after the second task starts.
              rejectOld = () => {
                const err = new Error('aborted');
                err.name = 'AbortError';
                reject(err);
              };
            });
          }
          newSignal = signal;
          return new Promise((_resolve, reject) => {
            signal.addEventListener('abort', () => {
              const err = new Error('aborted');
              err.name = 'AbortError';
              reject(err);
            }, {once: true});
          });
        },
      });

      const first = h.runner.run('old task');
      await new Promise((r) => setTimeout(r, 0));
      const oldAc = h.ctl.current;

      h.runner.newChat();
      const second = h.runner.run('new task');
      await new Promise((r) => setTimeout(r, 0));
      const newAc = h.ctl.current;
      expect(newAc).not.toBeNull();
      expect(newAc).not.toBe(oldAc);

      // Now let the old run settle; it must NOT clear ctl.current or busy for the new task.
      rejectOld();
      await first;

      expect(h.ctl.current).toBe(newAc);
      expect(h.busy).toBe(true);
      expect(newSignal.aborted).toBe(false);

      // Pressing Stop aborts the new task.
      h.ctl.current.abort();
      await second;
      expect(newSignal.aborted).toBe(true);
      expect(h.ctl.current).toBeNull();
      expect(h.busy).toBe(false);
      expect(h.savedCalls).toEqual([]);
    });
  });

  test('bails out on stale generation even if runTask resolves 200 or browser-pod runInBrowser settles after newChat()', async () => {
    await withBrowserGlobals(async () => {
      let resolvePod;
      const h = makeHarness({
        chatId: 'c_pod',
        podOk: () => true,
        getPod: () => Promise.resolve(true),
        runTask: () => Promise.resolve({status: 409}),
        runInBrowser: (_payload, onEv, signal) => new Promise((resolve) => {
          onEv({type: 'delta', text: 'pod output'});
          resolvePod = () => resolve({status: 200});
          signal.addEventListener('abort', () => resolve({status: 200}), {once: true});
        }),
      });

      const p = h.runner.run('pod task');
      await new Promise((r) => setTimeout(r, 0));
      h.runner.newChat();
      if (resolvePod) resolvePod();
      await p;

      expect(h.hist.current).toEqual([]);
      expect(h.savedCalls).toEqual([]);
      expect(h.turns).toEqual([]);
    });
  });

  test('persist() refuses to save when id does not match chatIdRef.current', async () => {
    await withBrowserGlobals(async () => {
      const h = makeHarness({
        chatId: 'c_new',
        initialHist: [{role: 'user', content: 'hi'}],
        runTask: () => Promise.resolve({status: 200}),
      });
      expect(h.runner.persist('c_old')).toBe(false);
      expect(h.savedCalls).toEqual([]);
    });
  });
});

describe('an unsent attachment (#911)', () => {
  test('is cleared by newChat(), which openChat() goes through too', async () => {
    await withBrowserGlobals(async () => {
      let files = [{name: 'f.txt'}];
      const h = makeHarness({setFiles: (v) => { files = v; }});
      h.runner.newChat();
      expect(files).toEqual([]);
    });
  });
});

test('search and directions reopen in request order without entering either model history', async () => {
  const model = [{role: 'user', content: 'Six times seven?'}, {role: 'assistant', content: '42'}];
  const h = makeHarness({initialHist: model});
  const search = h.runner.startConnector('search the web for flights');
  const route = h.runner.startConnector('directions from Ljubljana to Bled by bike');
  const map = '**57.2 km** [Open on the map](https://maps.flisk.si/)';
  const results = '[Flights](https://example.org/shop/1234567890abcdef)';
  await route({ok: true, text: map});
  expect(h.loadChats()[0].msgs.map((m) => m.content)).toEqual([...model.map((m) => m.content), 'directions from Ljubljana to Bled by bike', map]);
  await search({ok: true, text: results});
  const {msgs, turns} = restoreTurns(h.loadChats()[0].msgs, newTurn, () => 'id');
  expect(turns.map((x) => x.t.answer)).toEqual(['42', results, map]);
  expect(shopStateOf(msgs)).toBe('');
  expect(serverMsgs(msgs)).toEqual(model);
  expect(loginMessages(msgs, 'next')).toEqual([...model, {role: 'user', content: 'next'}]);
});

test('connector history skips failures, pending approvals and late replies in a new chat', async () => {
  const h = makeHarness();
  await h.runner.startConnector('search')({ok: false, text: 'offline'});
  await h.runner.startConnector('search')({ok: true, pending: {id: 'secret'}, text: 'approve'});
  expect(h.hist.current).toEqual([]);
  const finish = h.runner.startConnector('directions');
  h.runner.newChat();
  await finish({ok: true, text: 'old route'});
  expect(h.hist.current).toEqual([]);
  expect(h.savedCalls).toEqual([]);
});

test('a standalone connector supplies the sidebar title and keeps a long route intact', async () => {
  const h = makeHarness();
  const task = 'directions from Ljubljana to Bled by bike';
  const text = 'Turn left. '.repeat(500) + '[Map](https://maps.flisk.si/)';
  await h.runner.startConnector(task)({ok: true, text});
  expect(h.loadChats()[0]).toMatchObject({title: task, msgs: [{content: task}, {content: text}]});
});

test('a search completed during an earlier model turn reopens after the model answer', async () => {
  await withBrowserGlobals(async () => {
    const started = Promise.withResolvers();
    const finish = Promise.withResolvers();
    const h = makeHarness({runTask: async (_payload, onEvent) => {
      started.resolve();
      await finish.promise;
      onEvent({type: 'answer', text: '42'});
      return {status: 200};
    }});
    const run = h.runner.run('Six times seven?');
    await started.promise;
    await h.runner.startConnector('search the web for flights')({ok: true, text: 'Flights'});
    const id = h.runner.saveOnLeave();
    expect(h.loadChats().find((c) => c.id === id).msgs.map((m) => m.content))
      .toEqual(['Six times seven?', 'search the web for flights', 'Flights']);
    finish.resolve();
    await run;
    const {turns} = restoreTurns(h.loadChats()[0].msgs, newTurn, () => 'id');
    expect(turns.map(({task, t}) => [task, t.answer]))
      .toEqual([['Six times seven?', '42'], ['search the web for flights', 'Flights']]);
  });
});

test('a running task is listed in the sidebar at once, but saved only when it is answered (#587)', async () => {
  await withBrowserGlobals(async () => {
    const started = Promise.withResolvers();
    const done = Promise.withResolvers();
    const h = makeHarness({
      runTask: async (_payload, onEv) => { started.resolve(); await done.promise; onEv({type: 'answer', text: 'Kiwi'}); return {status: 200}; },
    });
    const pending = h.runner.run('say the word kiwi');
    await started.promise;
    expect(h.chats).toHaveLength(1);
    expect(h.chats[0].id).toBe(h.chatIdRef.current);
    expect(h.loadChats()).toEqual([]);
    done.resolve();
    await pending;
    expect(h.chats).toHaveLength(1);
    expect(h.loadChats()).toHaveLength(1);
  });
});

test('a stopped task leaves no sidebar entry behind (#587)', async () => {
  await withBrowserGlobals(async () => {
    const started = Promise.withResolvers();
    const h = makeHarness({
      runTask: (_p, _onEv, signal) => new Promise((_res, rej) => { started.resolve(); signal.addEventListener('abort', () => { const e = new Error('x'); e.name = 'AbortError'; rej(e); }, {once: true}); }),
    });
    const pending = h.runner.run('stop me');
    await started.promise;
    expect(h.chats).toHaveLength(1);
    h.ctl.current.abort();
    await pending;
    expect(h.chats).toEqual([]);
  });
});
