// Runs the shop that the AI changed and says what it does. It is code nobody read yet, so it gets a process of its own: an empty
// environment (no key of the evaluator), a folder with only these files that it cannot write to, no other programs, and 5 seconds.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const PROBE = `
const mark = process.argv[2], out = {};
const lines = [], logs = [];
globalThis.document = { getElementById: () => ({ append: (x) => lines.push(x.textContent) }), createElement: () => ({ textContent: '' }) };
const write = process.stdout.write.bind(process.stdout);
console.log = (...x) => logs.push(x.join(' '));
const tried = (work) => { try { return work(); } catch (e) { return 'error: ' + e.message; } };
const price = await import('./src/price.js'), shop = await import('./src/products.js');
out.products = shop.products;
out.vat = price.VAT;
out.withVat = [10, 12.5].map((n) => tried(() => price.withVat(n)));
const item = (price, count) => ({ price, count });
out.total = [[], [item(12, 2)], [item(12, 2), item(14, 1), item(0.5, 3)]].map((x) => tried(() => price.total(x)));
if (price.discount) out.discount = [[100, 10], [19.99, 15], [50, 0]].map((x) => tried(() => price.discount(...x)));
await import('./src/main.js');
write(mark + JSON.stringify({ ...out, lines, logs }) + '\\n');
`;

/** What the files do: products, prices, the lines on the page. Null when they do not run. */
export function outcome(files) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'flisk-code-eval-')));
  try {
    const own = Object.fromEntries(Object.entries(files).filter(([path]) => /^src\/[\w-]+\.js$/.test(path)));
    for (const [path, text] of Object.entries({ ...own, 'package.json': '{"type":"module"}', 'probe.js': PROBE })) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), text);
    }
    const mark = crypto.randomUUID();
    const run = spawnSync('node', ['--experimental-permission', `--allow-fs-read=${dir}/*`, join(dir, 'probe.js'), mark], { cwd: dir, env: { PATH: process.env.PATH }, timeout: 5000, encoding: 'utf8', maxBuffer: 1e6 });
    if (run.error?.code === 'ENOENT') throw new Error('node is needed to run the changed code');
    const line = String(run.stdout || '').split('\n').find((l) => l.startsWith(mark));
    return line ? JSON.parse(line.slice(mark.length)) : null;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
