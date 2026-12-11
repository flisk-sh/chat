// Build the web app first with bun run --cwd web build.
// Run with bun scripts/attachment-qa.mjs (optional CHROMIUM_PATH override).
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const dist = new URL('../web/dist/', import.meta.url);
const server = Bun.serve({
  hostname: '127.0.0.1',
  port: 0,
  fetch(request) {
    const pathname = new URL(request.url).pathname;
    if (pathname.startsWith('/api/')) return Response.json({});
    return new Response(Bun.file(new URL('.' + (pathname === '/' ? '/index.html' : pathname), dist)));
  },
});
let browser;
try {
  browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || undefined});
  const page = await browser.newPage();
  await page.route('**/*', (route) => route.request().url().startsWith(server.url.origin)
    ? route.continue() : route.abort());
  await page.goto(server.url.href);
  const composer = page.locator('.one-row [contenteditable]').first();
  await composer.waitFor();
  const dispatch = (type, files) => composer.evaluate((el, {type, files}) => {
    const data = new DataTransfer();
    for (const [name, bytes] of files) data.items.add(new File([new Uint8Array(bytes)], name, {type: 'application/octet-stream'}));
    const options = {bubbles: true, cancelable: true};
    return el.dispatchEvent(type === 'paste'
      ? new ClipboardEvent(type, {...options, clipboardData: data})
      : new DragEvent(type, {...options, dataTransfer: data}));
  }, {type, files});
  const batch = [['large.bin', 3_000_000], ['over-size.bin', 2_500_000]];
  await dispatch('dragenter', batch);
  const preview = page.getByText('Drop files to attach');
  await preview.waitFor();
  assert.equal(await dispatch('drop', batch), false);
  await preview.waitFor({state: 'detached'});
  await page.locator('.one-row').getByText('large.bin', {exact: true}).waitFor();
  await page.getByText(/over-size\.bin.*would make/).waitFor();
  assert.equal(await dispatch('drop', [['two.bin', 10], ['three.bin', 10], ['over-count.bin', 10]]), false);
  for (const name of ['two.bin', 'three.bin']) {
    await page.locator('.one-row').getByText(name, {exact: true}).waitFor();
  }
  await page.getByText(/left out.*over-count\.bin/i).waitFor();
  assert.equal(await page.locator('.one-row').getByText(/over-(size|count)\.bin/).count(), 0);
  await page.reload();
  await composer.waitFor();
  assert.equal(await dispatch('paste', [['pasted.bin', 10]]), false);
  await page.locator('.one-row').getByText('pasted.bin', {exact: true}).waitFor();
  console.log('File drop, limits, and paste passed.');
} finally {
  await browser?.close();
  server.stop();
}
