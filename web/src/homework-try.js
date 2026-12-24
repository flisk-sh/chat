// Who sees homework from photos before it is on for everybody (docs/adr/0017): ?homework=try turns it on in this browser and it stays
// on, ?homework=off turns it off. When it is on for everybody, nobody is a tester any more.
import {BOOT, lsGet, lsSet} from './api.js';

const KEY = 'flisk-homework-try';

export function readTry(search, {on, get, set}) {
  if (on) return false;
  const asked = new URLSearchParams(search || '').get('homework');
  if (asked === 'try') set(KEY, '1');
  if (asked === 'off') set(KEY, '');
  return asked === 'try' || (asked !== 'off' && get(KEY) === '1');
}

export const HOMEWORK_TRY = (() => { try { return readTry(location.search, {on: !!BOOT.homework, get: lsGet, set: lsSet}); } catch (e) { return false; } })();
export const HOMEWORK_ON = !!BOOT.homework || HOMEWORK_TRY;
