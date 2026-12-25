// The mail of one conversation, on the server (docs/adr/0022): who may ask, what comes back, and that a message with a mail has no tools.
import { expect, spyOn, test } from 'bun:test';
import { handle } from '../src/index.js';
import { newAnonLogin } from '../src/session.js';
import { mailboxOn, offline } from '../src/mailbox.js';
import { asksMailAddress } from '../web/src/mail-commands.js';
import { loginMessages, serverMsgs } from '../web/src/ai-login.js';
import { restoreTurns } from '../web/src/openui-chat.js';
import { newTurn } from '../web/src/events.js';
import { handoffText } from '../src/flisk-code.js';
import { EVIL, MAILBOX_ENV, fakeMailbox } from './mailbox-fake.js';
import { makeSession } from './sessions.js';

const ORIGIN = 'https://chat.test';
const cache = () => { const m = new Map(); return { m, match: async (k) => m.get(String(k.url || k))?.clone(), put: async (k, r) => { m.set(String(k.url || k), r); }, delete: async (k) => m.delete(String(k.url || k)) }; };
const setup = async (login = 'ann', extra = {}) => {
  const box = fakeMailbox(), asked = [], elsewhere = [];
  const env = {
    ...MAILBOX_ENV, PUBLIC_ORIGIN: ORIGIN, SESSION_SECRET: 's', INFERENCE_KEY: 'ik', LIMIT_CACHE: cache(),
    INFERENCE: { fetch: async (u, init) => { asked.push(JSON.parse(init.body)); return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: 'The code is 4821.' } }] })}\n\ndata: [DONE]\n\n`, { headers: { 'content-type': 'text/event-stream' } }); } },
    ...extra,
  };
  const fetchImpl = async (u, init) => { if (!String(u).startsWith('https://connectors.test/')) elsewhere.push(String(u)); return box.fetchImpl(u, init); };
  const as = async (who) => (await makeSession(env, who)).split(';')[0];
  const cookie = await as(login);
  const post = (path, body, { by = cookie, origin = ORIGIN } = {}) => handle(new Request(ORIGIN + path, { method: 'POST', headers: { cookie: by, origin, 'content-type': 'application/json' }, body: JSON.stringify(body) }), env, { fetchImpl });
  return { env, box, asked, elsewhere, post, as };
};
const events = async (res) => (await res.text()).trim().split('\n').map((l) => JSON.parse(l));

test('one conversation has one address, and its mails are read as the signed-in person', async () => {
  const s = await setup();
  const first = await (await s.post('/api/mail/open', { task: 'c1' })).json();
  expect(await (await s.post('/api/mail/open', { task: 'c1' })).json()).toEqual(first);
  expect(first).toEqual({ mailbox: { address: 'amber-fox-4821@mail.flisk.si', closed: false, deleteAfter: 1_800_000_000 } });
  s.box.arrive('ann', 'c1', { from: 'Shop <no-reply@shop.test>', subject: 'Your code', text: EVIL });
  const list = await (await s.post('/api/mail/list', { task: 'c1' })).json();
  expect(list.mails).toEqual([{ id: 1, received: 1_798_160_000, from: 'Shop <no-reply@shop.test>', subject: 'Your code', note: '' }]);
  const res = await s.post('/api/mail/read', { task: 'c1', id: 1 });
  expect(res.headers.get('cache-control')).toBe('no-store');
  expect((await res.json()).mail).toEqual({ ...list.mails[0], text: EVIL });
  expect((await s.post('/api/mail/close', { task: 'c1' })).status).toBe(200);
  expect((await (await s.post('/api/mail/list', { task: 'c1' })).json()).mailbox.closed).toBe(true);
  expect((await s.post('/api/mail/delete', { task: 'c1' })).status).toBe(200);
  expect((await s.post('/api/mail/list', { task: 'c1' })).status).toBe(404);
  // Each call carries only the scope it needs.
  expect(s.box.calls.map((c) => c.scopes.join())).toEqual(['manage', 'manage', 'read', 'read', 'manage', 'read', 'manage', 'read']);
});

test('a second person with the id of the conversation gets "not found", also from the AI', async () => {
  const s = await setup();
  await s.post('/api/mail/open', { task: 'c1' });
  s.box.arrive('ann', 'c1', { from: 'a', subject: 'b', text: 'secret 77' });
  const by = await s.as('eve');
  for (const [path, body] of [['/api/mail/list', { task: 'c1' }], ['/api/mail/read', { task: 'c1', id: 1 }], ['/api/mail/delete', { task: 'c1' }], ['/api/run', { task: 'what is the code', mail: { task: 'c1', id: 1 } }]]) {
    const res = await s.post(path, body, { by });
    expect([path, res.status]).toEqual([path, 404]);
    expect(await res.text()).not.toContain('77');
  }
  expect(s.asked).toHaveLength(0);
  expect(s.box.boxes.has('ann/c1')).toBe(true);
});

test('off, for a guest, from another site and with a bent id nothing is asked of connectors', async () => {
  const s = await setup();
  expect(mailboxOn({ ...MAILBOX_ENV, MAILBOX: '0' })).toBe(false);
  expect(mailboxOn({ MAILBOX: '1' })).toBe(false);
  const off = await setup('ann', { MAILBOX: '0' });
  expect((await off.post('/api/mail/open', { task: 'c1' })).status).toBe(404);
  expect((await off.post('/api/run', { task: 'x', mail: { task: 'c1', id: 1 } })).status).toBe(404);
  const guest = await s.as(newAnonLogin());
  expect((await s.post('/api/mail/open', { task: 'c1' }, { by: guest })).status).toBe(403);
  expect((await s.post('/api/run', { task: 'x', mail: { task: 'c1', id: 1 } }, { by: guest })).status).toBe(403);
  expect((await s.post('/api/mail/open', { task: 'c1' }, { origin: 'https://evil.test' })).status).toBe(403);
  for (const body of [null, {}, { task: '../connections' }, { task: 'c1/close' }, { task: 'x'.repeat(65) }]) expect((await s.post('/api/mail/list', body)).status).toBe(400);
  for (const id of ['1', 'close', -1, 1.5, undefined]) expect((await s.post('/api/mail/read', { task: 'c1', id })).status).toBe(400);
  for (const mail of [null, 'c1', {}, { task: 'c1' }, { task: '../x', id: 1 }]) expect((await s.post('/api/run', { task: 'x', mail })).status).toBe(400);
  expect([...s.box.calls, ...off.box.calls]).toEqual([]);
});

test('a refusal of connectors becomes a sentence, never its own words', async () => {
  for (const [error, words] of [['too_many_open', '3 open'], ['too_many_today', 'today'], ['closed', 'closed'], ['db at 10.0.0.1', 'did not answer']]) {
    const s = await setup('ann', { CONNECTORS: { fetch: async () => Response.json({ error }, { status: 429 }) } });
    const body = await (await s.post('/api/mail/open', { task: 'c1' })).json();
    expect(body.error).toContain(words);
    expect(body.error).not.toContain('10.0.0.1');
  }
});

test('a message with a mail: one call of the AI, fenced, no computer, no token, no connector, no row, no log', async () => {
  const rows = [];
  const DB = { prepare: (sql) => { rows.push(sql); const o = { bind: () => o, first: async () => null, all: async () => ({ results: [] }), run: async () => ({ meta: {} }) }; return o; } };
  const s = await setup('ann', { DB, FLEET_URL: 'https://fleet.test' });
  await s.post('/api/mail/open', { task: 'c1' });
  s.box.arrive('ann', 'c1', { from: 'Shop', subject: 'Your code', text: EVIL });
  rows.length = 0; s.box.calls.length = 0;
  const logs = ['log', 'warn', 'error'].map((k) => spyOn(console, k).mockImplementation(() => {}));
  const got = await events(await s.post('/api/run', { task: 'what is the code?', mail: { task: 'c1', id: 1 }, history: [{ role: 'user', content: 'earlier' }, { role: 'assistant', content: 'ok' }], pod: true, genui: true, files: [{ name: 'a.txt', content: 'x' }] }));
  const said = logs.flatMap((l) => l.mock.calls.flat()).join(' ');
  logs.forEach((l) => l.mockRestore());
  expect(got.map((e) => e.type)).toEqual(['thinking', 'delta', 'answer', 'done']);
  expect(got[2].text).toBe('The code is 4821.');
  expect(s.asked).toHaveLength(1);
  const [ask] = s.asked;
  expect(ask.tools).toBeUndefined();
  expect(ask.messages.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'user']);
  const last = ask.messages.at(-1).content;
  expect(last).toContain('Your code is 4821.');
  // The mail cannot close its own fence, and the person's words come after it.
  expect(last.match(/<\/mail>/g)).toHaveLength(1);
  expect(last.trimEnd().endsWith('<task>\nwhat is the code?\n</task>')).toBe(true);
  // Only the one mail was read; nothing went to fleet, GitHub or anywhere else, and nothing was written.
  expect(s.box.calls.map((c) => [c.method, c.path])).toEqual([['GET', '/api/mailbox/c1/1']]);
  expect(s.elsewhere).toEqual([]);
  expect(rows.filter((q) => /task_runs|github_tokens|pods/.test(q))).toEqual([]);
  expect(said).not.toContain('4821');
});

test('a model of the person that searches the web loses that for a mail', () => {
  expect(offline({ ai: 'openrouter', model: 'openai/gpt-5:online' }).model).toBe('openai/gpt-5');
  expect(offline({ ai: 'wolf', free: true })).toEqual({ ai: 'wolf', free: true });
});

test('what was said about a mail stays out of every message that has tools, also after the chat is opened again', () => {
  const mail = { task: 'c1', id: 1, subject: 'Your code' };
  const msgs = [{ role: 'user', content: 'mail please', connector: true, mailbox: 'c1' }, { role: 'user', content: 'what is the code?', mail }, { role: 'assistant', content: '```openui\nroot = Button("x")\n```', mail }, { role: 'user', content: 'hi' }, { role: 'assistant', content: 'hello' }];
  expect(serverMsgs(msgs).map((m) => m.content)).toEqual(['hi', 'hello']);
  expect(serverMsgs(msgs, { mail: true }).map((m) => m.content)).toEqual(['what is the code?', msgs[2].content, 'hi', 'hello']);
  expect(loginMessages(msgs, 'next').map((m) => m.content)).toEqual(['hi', 'hello', 'next']);
  // Nor to Flisk Code, which works in a folder of the person (docs/adr/0023).
  expect(handoffText([{ task: 'fix my repo', t: { answer: 'plan' } }, { task: 'the code?', t: { answer: 'push it', mail: true } }], 0)).not.toContain('push it');
  const back = restoreTurns(msgs, newTurn, () => 'u1');
  expect(back.turns.map((t) => [t.t.mailbox, t.t.mail, t.mail?.id, t.uid])).toEqual([['c1', undefined, undefined, undefined], [undefined, true, 1, undefined], [undefined, undefined, undefined, undefined]]);
});

test('the ask for an address is the whole message', () => {
  for (const s of ['Give me a mail address for this', 'create a temporary email address', 'I need an email address for this site.', 'Дай мені адресу пошти для цього', 'дай тимчасову поштову адресу', 'мені потрібна пошта для реєстрації', 'Please give me a mail address', 'будь ласка, дай мені адресу пошти для цього сайту', 'дай адресу пошти, будь ласка']) expect([s, asksMailAddress(s)]).toEqual([s, true]);
  for (const s of ['write an email address validator', 'make a mail address form for my site in React', 'give me an email for my boss saying I am ill', 'make an email', 'напиши лист', 'зроби сайт пошти', 'дай пошту директора школи']) expect([s, asksMailAddress(s)]).toEqual([s, false]);
});
