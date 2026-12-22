import { describe, expect, test } from 'bun:test';
import { namesComputer } from '../src/computer-ask.js';

describe('namesComputer', () => {
  test('a task that asks for a computer or a terminal', () => {
    expect(namesComputer('On a computer, run a terminal command that prints hello world and the date')).toBe(true);
    expect(namesComputer('run a script that renames my photos')).toBe(true);
  });
  test('a plain question or a web request does not', () => {
    expect(namesComputer('Who wrote the song Yesterday?')).toBe(false);
    expect(namesComputer('A bakery menu page')).toBe(false);
    expect(namesComputer(undefined)).toBe(false);
  });
});

describe('fleetClient signs as chat, or as chat-e2e for the live test', () => {
  const claims = async (opts) => {
    const { fleetClient } = await import('../src/fleet.js');
    const { FLEET_KEY } = await import('./fleet-key.js');
    let auth;
    await fleetClient({ ...FLEET_KEY }, 'flisk-chat-e2e', async (_url, init) => { auth = init.headers.authorization; return new Response('{}'); }, opts).connections();
    return JSON.parse(Buffer.from(auth.split('.')[1], 'base64url'));
  };
  test('chat by default', async () => expect((await claims()).iss).toBe('chat'));
  test('chat-e2e when asked', async () => expect((await claims({ iss: 'chat-e2e' })).iss).toBe('chat-e2e'));
});
