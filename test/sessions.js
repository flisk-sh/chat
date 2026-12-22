// Test-only: the cookie of a signed-in person or of a guest, as chat sets it. A test that gives its env no PUBLIC_ORIGIN asks at chat.test.
import { auth, guestCookie, isAnon } from '../src/session.js';

export const makeSession = (env, login, now = Date.now(), id = 1) =>
  isAnon(login) ? guestCookie(env, login, now) : auth.cookie({ ...env, PUBLIC_ORIGIN: env.PUBLIC_ORIGIN || 'https://chat.test' }, { login, id }, now);
