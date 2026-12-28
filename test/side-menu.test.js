import { expect, test } from 'bun:test';
import { chatPage } from '../src/app-page.js';

test('only a signed-in person on the full page is offered the Flisk side menu', () => {
  expect(chatPage({ login: 'sample-user', id: 1 })).toContain('window.fliskMenu=');
  expect(chatPage({ login: 'sample-user', id: 1, embed: true })).not.toContain('window.fliskMenu');
  expect(chatPage({ login: 'anon-0123456789abcdef', id: 0, anon: true })).not.toContain('window.fliskMenu');
  expect(chatPage({})).not.toContain('window.fliskMenu');
});

test('the menu stays folded beside the list of chats, and its rows are pages of Chat', () => {
  const page = chatPage({ login: 'sample-user', id: 1 });
  const menu = new Function(`const window={};${/window\.fliskMenu=\{.*?\]\};/.exec(page)[0]}return window.fliskMenu`)();
  expect(menu.folded).toBe(true);
  expect(menu.rows.map((r) => r.href)).toEqual(['/', '/reviews']);
});
