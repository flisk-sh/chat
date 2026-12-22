import { describe, expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { makeKeys, signToken } from './login-signer.js';
import { makeSession } from './sessions.js';

const ORIGIN = 'https://chat.test';
const keys = await makeKeys();
const other = await makeKeys();
const env = { PUBLIC_ORIGIN: ORIGIN, SESSION_SECRET: 's', LOGIN_PUBLIC_KEY: keys.publicKey };
const done = (s, token, cookie = `__Host-flisk_chat_state=${s}.%2F`) => handle(new Request(`${ORIGIN}/auth/done?s=${s}&flisk_token=${encodeURIComponent(token)}`, { headers: { cookie } }), env, {});

describe('sign-in through login.flisk.si', () => {
  test.each(['/auth/done?s=bad', '/auth/callback'])('%s returns a compact sign-in error', async (path) => {
    const response = await handle(new Request(ORIGIN + path), env, {});
    const body = await response.text();
    expect(response.status).toBe(400);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(new TextEncoder().encode(body).byteLength).toBeLessThan(5000);
    expect(body).toContain('<h1>Sign-in failed</h1>');
    expect(body).toContain('href="/">Back to chat</a>');
    expect(body).not.toContain('<script');
  });

  test('/auth/start goes to login.flisk.si with a state cookie, needing no GitHub app', async () => {
    const res = await handle(new Request(`${ORIGIN}/auth/start`), env, {});
    const to = new URL(res.headers.get('location'));
    expect(to.origin + to.pathname).toBe('https://login.flisk.si/start');
    const s = new URL(to.searchParams.get('return')).searchParams.get('s');
    expect(res.headers.get('set-cookie')).toContain(`__Host-flisk_chat_state=${s}.%2F`);
  });
  test('?switch=1 opens the account picker for a person who is signed in; without it they go home', async () => {
    const cookie = (await makeSession(env, 'ann')).split(';')[0];
    const start = (query) => handle(new Request(`${ORIGIN}/auth/start${query}`, { headers: { cookie } }), env, {});
    expect((await start('')).headers.get('location')).toBe('/');
    expect(new URL((await start('?switch=1')).headers.get('location')).searchParams.get('prompt')).toBe('select_account');
  });
  test('?again=1 still asks GitHub for repo access', async () => {
    const res = await handle(new Request(`${ORIGIN}/auth/start?again=1`), { ...env, GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 'x' }, {});
    expect(res.headers.get('location')).toContain('github.com/login/oauth/authorize');
  });
  test('a good token signs the visitor in', async () => {
    const r = await done('x', await signToken(keys.signingKey, { login: 'ann', id: 1, aud: ORIGIN }));
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toBe('/');
    const set = r.headers.getSetCookie();
    expect(set.some((c) => /^__Host-flisk_chat=[^;]+; /.test(c))).toBe(true);
    expect(set.some((c) => c.startsWith('__Host-chat_sess=;'))).toBe(true); // the guest id this browser had goes away
  });
  test.each([
    ['another site', () => signToken(keys.signingKey, { login: 'ann', id: 1, aud: 'https://learn.flisk.si' })],
    ['another key', () => signToken(other.signingKey, { login: 'ann', id: 1, aud: ORIGIN })],
    ['an expired token', () => signToken(keys.signingKey, { login: 'ann', id: 1, aud: ORIGIN }, Date.now() - 3600e3)],
    ['an anonymous-looking login', () => signToken(keys.signingKey, { login: 'anon-1', id: 1, aud: ORIGIN })],
  ])('refuses %s', async (_, make) => {
    expect((await done('x', await make())).status).toBe(400);
  });
  test('refuses a wrong or missing state', async () => {
    const t = await signToken(keys.signingKey, { login: 'ann', id: 1, aud: ORIGIN });
    expect((await done('x', t, '__Host-flisk_chat_state=y.%2F')).status).toBe(400);
    expect((await done('x', t, '')).status).toBe(400);
  });
});
