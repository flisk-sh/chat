import { expect, test } from 'bun:test';
import { readSession } from '../src/session.js';
import { makeSession } from './sessions.js';

const env = { SESSION_SECRET: 'long-secret' };
const ann = { login: 'ann', id: 1 };
const guest = 'anon-0123456789abcdef';
const read = (cookie, now) => readSession(env, new Request('https://chat.test/', { headers: { cookie } }), now);
const pair = async (login) => (await makeSession(env, login)).split(';')[0];
const hmac = async (body) => {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return `${body}.${Buffer.from(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body))).toString('base64url')}`;
};

test('both session cookies are host-only', async () => {
  for (const [login, name] of [['ann', '__Host-flisk_chat='], [guest, '__Host-chat_sess=']]) {
    const cookie = await makeSession(env, login);
    expect(cookie.startsWith(name)).toBe(true);
    for (const part of ['Path=/', 'Secure', 'HttpOnly']) expect(cookie).toContain(part);
    expect(cookie).not.toContain('Domain');
  }
});

test('a guest cookie holds a guest only: a name in it, also one chat signed before, signs nobody in', async () => {
  const later = Date.now() + 86400_000;
  for (const body of [`ann.${later}`, `ann.1.${later}`, `${guest}.1.${later}`]) expect(await read(`__Host-chat_sess=${await hmac(body)}`)).toBe(null);
  expect(await read(`__Host-chat_sess=${await hmac(`${guest}.${later}`)}`)).toEqual({ login: guest });
});

test('a changed or expired cookie is nobody', async () => {
  for (const login of ['ann', guest]) {
    const cookie = await pair(login);
    expect(await read(`${cookie}x.y`)).toBe(null);
    expect(await read(cookie, Date.now() + 91 * 86400_000)).toBe(null);
  }
  expect(await read((await pair(guest)).replace('0123', '4567'))).toBe(null);
});

test('an old guest cookie keeps its guest id, and a signed-in person wins over a guest', async () => {
  const old = (await pair(guest)).replace('__Host-', '');
  expect(await read(old)).toEqual({ login: guest });
  expect(await read(`${await pair(guest)}; ${await pair('ann')}`)).toEqual(ann);
});
