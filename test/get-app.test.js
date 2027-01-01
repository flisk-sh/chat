import { describe, expect, test } from 'bun:test';
import { handle } from '../src/index.js';

describe('the app', () => {
  test('GET /app says how to install on each device and may read the manifest', async () => {
    const res = await handle(new Request('https://chat.test/app'), {});
    expect(res.status).toBe(200);
    expect(res.headers.get('content-security-policy')).toContain("manifest-src 'self'");
    const page = await res.text();
    expect(page).toContain('<link rel="manifest" href="/manifest.webmanifest">');
    for (const device of ['Android', 'iPhone, iPad', 'Windows', 'Mac', 'Linux']) expect(page).toContain(`<th scope="row">${device}</th>`);
  });
  test('the header links to it', async () => {
    expect(await Bun.file(new URL('../web/src/App.jsx', import.meta.url)).text()).toContain('href="/app"');
  });
});
