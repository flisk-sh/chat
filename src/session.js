// Two sessions. A signed-in person has the session of every Flisk site (flisk-session.js, shared from flisk-sh/gel). A guest has
// chat's own cookie, "<anon id>.<expiry ms>.<hmac>": the shared file knows people with a GitHub account only.
import { fliskSession } from './flisk-session.js';
import { ownsName } from './people.js';

export const auth = fliskSession({ slug: 'chat', days: 7 });
// What the shared file reads from env. A copy of chat without PUBLIC_ORIGIN goes by the address it is asked at.
export const siteOf = (env, request) => ({ ...env, PUBLIC_ORIGIN: env.PUBLIC_ORIGIN || new URL(request.url).origin });

const enc = new TextEncoder();
// __Host-: only this host can set it, so another flisk.si site cannot put its own session in a visitor's browser.
const COOKIE = '__Host-chat_sess';
// The name before that. Still read, so guests keep their chats; remove after March 2027 (ANON_DAYS later).
const OLD_COOKIE = 'chat_sess';

async function hmac(secret, text) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(text));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const secretOf = (env) => env.SESSION_SECRET || '';

// Compares two secrets without stopping at the first different character.
export function safeEqual(a, b) {
  a = String(a); b = String(b);
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}

// A visitor who has not signed in with GitHub still gets a private id, so chat works with no account. The id lives in
// this browser's cookie only ("anon-" plus 16 hex digits, which fleet accepts like a GitHub name); GitHub sign-in refuses
// any name that starts with "anon-", so nobody can take one over.
export const ANON_DAYS = 90;
export const isAnon = (login) => /^anon-[a-f0-9]{16}$/.test(String(login || ''));
export const newAnonLogin = () => `anon-${[...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('')}`;

export async function guestCookie(env, id, now = Date.now()) {
  const body = `${id}.${now + ANON_DAYS * 86400_000}`;
  return `${COOKIE}=${body}.${await hmac(secretOf(env), body)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${ANON_DAYS * 86400}`;
}

// What the page is given for a guest who has no cookie yet. It is not an id and never reaches a table: isAnon() is false for it.
export const GUEST_PENDING = 'anon-pending';

const clear = (name) => `${name}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
export const clearGuest = () => clear(COOKIE);
// Every cookie that says who this browser is.
export const forgetCookies = (site) => [auth.signOut(site), clearGuest(), clear(OLD_COOKIE)];

// Who is asking: { login, id } for a signed-in person, { login } for a guest, or null.
export async function readSession(env, request, now = Date.now()) {
  if (!secretOf(env)) return null;
  const user = await auth.read(request, siteOf(env, request), now);
  // The name belongs to another account (src/people.js): this is no session, so nothing kept under the name is reachable.
  if (user && (await ownsName(env, user.login, user.id))) return { login: user.login, id: user.id };
  const cookies = request.headers.get('cookie') || '';
  const valueOf = (name) => new RegExp(`(?:^|;\\s*)${name}=([^;]+)`).exec(cookies)?.[1];
  const raw = valueOf(COOKIE) || valueOf(OLD_COOKIE);
  return raw ? guestIn(env, raw, now) : null;
}

async function guestIn(env, raw, now) {
  const at = raw.lastIndexOf('.');
  const body = raw.slice(0, at);
  const [login, exp, ...rest] = body.split('.');
  if (rest.length || !isAnon(login) || !(Number(exp) > now)) return null;
  return safeEqual(await hmac(secretOf(env), body), raw.slice(at + 1)) ? { login } : null;
}

// Forms post only from our own pages.
export const sameOrigin = (request, origin) => auth.fromOurPages(request, { PUBLIC_ORIGIN: origin });
