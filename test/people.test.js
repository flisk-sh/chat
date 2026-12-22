import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { handle } from '../src/index.js';
import { loadGithubToken, saveGithubToken } from '../src/github.js';
import { claimName, fillPeople, ownsName } from '../src/people.js';
import { readSession } from '../src/session.js';
import { makeSession } from './sessions.js';
import { fakeD1 } from './d1.js';
import { makeKeys, signToken } from './login-signer.js';

const ORIGIN = 'https://chat.test';
const keys = await makeKeys();
const schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
const newEnv = () => ({ PUBLIC_ORIGIN: ORIGIN, SESSION_SECRET: 's', KEY_SECRET: 'k', LOGIN_PUBLIC_KEY: keys.publicKey, DB: fakeD1(schema) });
const person = (env, login) => env.DB.prepare('SELECT github_id, reused FROM people WHERE login = ?').bind(login).first();
const oldRow = (env, login, created = '2026-03-02T10:00:00.000Z') => env.DB.prepare("INSERT INTO sites (id, login, html, created) VALUES (?, ?, '', ?)").bind(`${login}-site`, login, created).run();
// api.github.com/users/<login>: a map of login to [id, created_at]; a name that is not in it is a 404.
const github = (users, asked = []) => async (url) => {
  const login = url.split('/').pop();
  asked.push(login);
  const u = users[login];
  return u ? Response.json({ id: u[0], created_at: u[1] }) : new Response('{}', { status: 404 });
};
const never = async () => { throw new Error('GitHub must not be asked'); };
const request = (cookie, path = '/settings/data') => new Request(ORIGIN + path, { headers: { cookie } });
const cookieOf = (setCookie) => setCookie.split(';')[0];
const signIn = async (env, login, id, fetchImpl = never) => {
  const token = await signToken(keys.signingKey, { login, id, aud: ORIGIN });
  return handle(new Request(`${ORIGIN}/auth/done?s=x&flisk_token=${encodeURIComponent(token)}`, { headers: { cookie: '__Host-flisk_chat_state=x.%2F' } }), env, { fetchImpl });
};
const sessionCookie = (res) => cookieOf(res.headers.getSetCookie().find((c) => c.startsWith('__Host-flisk_chat=')) || '');

describe('the GitHub id behind a login name', () => {
  test('a new name is stored at sign-in without asking GitHub, and the session keeps the id', async () => {
    const env = newEnv();
    const res = await signIn(env, 'ann', 7);
    expect(res.status).toBe(302);
    expect(await person(env, 'ann')).toEqual({ github_id: 7, reused: 0 });
    expect(await readSession(env, request(sessionCookie(res)))).toEqual({ login: 'ann', id: 7 });
  });

  test('sign-in fills the id for a name whose rows the account is old enough to have made', async () => {
    const env = newEnv();
    await oldRow(env, 'ann');
    expect((await signIn(env, 'ann', 7, github({ ann: [7, '2020-01-01T00:00:00Z'] }))).status).toBe(302);
    expect(await person(env, 'ann')).toEqual({ github_id: 7, reused: 0 });
  });

  test('a first day of chat on the day the account was made is not a reused name', async () => {
    const env = newEnv();
    await env.DB.prepare("INSERT INTO user_days (login, day) VALUES ('ann', '2026-03-02')").run();
    await fillPeople(env, github({ ann: [7, '2026-03-02T23:00:00Z'] }));
    expect(await person(env, 'ann')).toEqual({ github_id: 7, reused: 0 });
  });

  test('a reused name stays empty, in the fill and at a later sign-in, and the log names nobody', async () => {
    const env = newEnv();
    await oldRow(env, 'ann');
    const users = github({ ann: [9, '2026-06-01T00:00:00Z'] });
    const lines = [], log = console.log;
    console.log = (...a) => lines.push(a.join(' '));
    try { await fillPeople(env, users); } finally { console.log = log; }
    expect(await person(env, 'ann')).toEqual({ github_id: null, reused: 1 });
    expect(lines.join('\n')).toContain('reused');
    expect(lines.join('\n')).not.toMatch(/ann|\b9\b/);
    expect((await signIn(env, 'ann', 9)).status).toBe(302);
    expect(await person(env, 'ann')).toEqual({ github_id: null, reused: 1 });
  });

  test('sign-in before the fill also leaves a reused name empty', async () => {
    const env = newEnv();
    await oldRow(env, 'ann');
    await signIn(env, 'ann', 9, github({ ann: [9, '2026-06-01T00:00:00Z'] }));
    expect(await person(env, 'ann')).toEqual({ github_id: null, reused: 1 });
  });

  test('another account under a stored name gets no session, and nothing is saved or read for it', async () => {
    const env = newEnv();
    await claimName(env, 'ann', 7);
    await saveGithubToken(env, 'ann', 'first-token', 'public_repo');
    const res = await signIn(env, 'ann', 8);
    expect(res.status).toBe(403);
    expect(res.headers.getSetCookie()).toEqual([]);
    expect(await person(env, 'ann')).toEqual({ github_id: 7, reused: 0 });

    // A session that is already there stops too.
    const theirs = cookieOf(await makeSession(env, 'ann', Date.now(), 8));
    expect(await readSession(env, request(theirs))).toBeNull();
    expect((await (await handle(request(theirs), env, {})).json()).named).toBe(false);
    await handle(request(theirs, '/auth/signout'), env, {});
    expect((await loadGithubToken(env, 'ann')).token).toBe('first-token');
  });

  test('the GitHub OAuth sign-in does not replace the token of another account', async () => {
    const env = { ...newEnv(), GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 'x' };
    await claimName(env, 'ann', 7);
    await saveGithubToken(env, 'ann', 'first-token', 'public_repo');
    const fetchImpl = async (url) => Response.json(url.includes('access_token') ? { access_token: 'second-token' } : { login: 'ann', id: 8 });
    const res = await handle(new Request(`${ORIGIN}/auth/callback?state=x&code=c`, { headers: { cookie: '__Host-chat_state=x' } }), env, { fetchImpl });
    expect(res.status).toBe(403);
    expect((await loadGithubToken(env, 'ann')).token).toBe('first-token');
  });

  test('an empty id behaves as before', async () => {
    const env = newEnv();
    await oldRow(env, 'ann');
    await fillPeople(env, github({}));
    expect(await person(env, 'ann')).toEqual({ github_id: null, reused: 0 });
    expect(await ownsName(env, 'ann', 8)).toBe(true);
    const cookie = cookieOf(await makeSession(env, 'ann', Date.now(), 8));
    expect(await readSession(env, request(cookie))).toEqual({ login: 'ann', id: 8 });
  });

  test('a session of another account under the name leaves this browser its guest id', async () => {
    const env = newEnv();
    await claimName(env, 'ann', 7);
    const guest = 'anon-0123456789abcdef';
    const both = [await makeSession(env, 'ann', Date.now(), 8), await makeSession(env, guest)].map(cookieOf).join('; ');
    expect(await readSession(env, request(both))).toEqual({ login: guest });
  });

  test('the fill takes a few names a run, skips guests, asks about each name once and stops when GitHub says to wait', async () => {
    const env = newEnv();
    for (const login of ['ann', 'ben', 'cat', 'anon-0123456789abcdef', '*']) await oldRow(env, login);
    const asked = [];
    const users = github({ ann: [1, '2020-01-01T00:00:00Z'], ben: [2, '2020-01-01T00:00:00Z'], cat: [3, '2020-01-01T00:00:00Z'] }, asked);
    expect(await fillPeople(env, async () => new Response('', { status: 403 }))).toEqual({ filled: 0 });
    expect(await fillPeople(env, users, 2)).toEqual({ filled: 2 });
    expect(await fillPeople(env, users, 2)).toEqual({ filled: 1 });
    expect(await fillPeople(env, users, 2)).toEqual({ filled: 0 });
    expect(asked.sort()).toEqual(['ann', 'ben', 'cat']);
  });
});
