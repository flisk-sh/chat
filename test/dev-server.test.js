// The local run in the README: http://localhost must show the page, not redirect to an https server that is not there.
import { expect, test } from 'bun:test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

test('the local dev server answers on http://localhost', async () => {
  const script = fileURLToPath(new URL('../scripts/dev-browser-pod.mjs', import.meta.url));
  const port = 20000 + (process.pid % 20000);
  const server = spawn('bun', [script, '.'], { env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    await once(server.stdout, 'data');
    const res = await fetch(`http://localhost:${port}/robots.txt`, { redirect: 'manual' });
    expect(res.status).toBe(200);
  } finally {
    server.kill();
  }
}, 30000);
