import { expect, test } from 'bun:test';
import { appPage, homePage } from '../src/page.js';

test('only a signed-in person is offered the Flisk side menu', () => {
  expect(appPage({ login: 'sample-user', id: 1 })).toContain('window.fliskMenu=');
  expect(appPage({ login: 'anon-0123456789abcdef', id: 0, anon: true })).not.toContain('window.fliskMenu');
  expect(homePage()).not.toContain('window.fliskMenu');
});
