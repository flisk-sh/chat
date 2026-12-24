// The phone shell of Agent testers: one package of Capacitor was updated without the others, and no phone started for weeks (docs/adr/0018).
import {expect, test} from 'bun:test';
import {readFileSync} from 'node:fs';

test('every part of Capacitor in the phone shell has the same major version, with both platforms', () => {
  const {packages} = JSON.parse(readFileSync(new URL('../testers/chat-wrapper/package-lock.json', import.meta.url), 'utf8'));
  const major = Object.fromEntries(['android', 'cli', 'core', 'ios'].map((name) => [name, packages[`node_modules/@capacitor/${name}`]?.version.split('.')[0]]));
  expect(new Set(Object.values(major)).size).toBe(1);
  expect(major.ios).toBeTruthy();
});
