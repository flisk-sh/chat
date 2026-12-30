import { expect, test } from 'bun:test';
import worker from '../src/index.js';

test('/usage leads to the usage of all of Flisk', async () => {
  const res = await worker.fetch(new Request('https://chat.flisk.si/usage'), {}, { waitUntil() {} });
  expect([res.status, res.headers.get('location')]).toEqual([302, 'https://platform.flisk.si/usage']);
});
