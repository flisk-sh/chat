import { isDeepStrictEqual } from 'node:util';

// The 20 small changes of connectors ADR 0159: what a person writes, and what the pull request has to hold. One small shop for all of them.
export const REPO = 'ann/shop';
export const FILES = {
  'README.md': '# Shop\n\nA small shop for candles.\n\n## Start\n\nOpen `index.html` in a browser.\n',
  'index.html': '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Candles</title>\n<link rel="stylesheet" href="css/style.css">\n</head>\n<body>\n<h1>Candles by Ann</h1>\n<p id="hours">Open Monday to Friday, 9:00 to 17:00</p>\n<ul id="list"></ul>\n<button id="buy">Buy</button>\n<footer>Write to hello@candles.example</footer>\n<script type="module" src="src/main.js"></script>\n</body>\n</html>\n',
  'css/style.css': ':root {\n  --accent: #cc3300;\n}\nbody { font: 16px/1.5 sans-serif; margin: 2rem; }\nbutton { background: var(--accent); color: #fff; border: 0; padding: 8px 12px; }\n',
  'src/price.js': 'export const VAT = 0.19;\n\nexport function withVat(net) {\n  return Math.round(net * (1 + VAT) * 100) / 100;\n}\n\nexport function total(items) {\n  let sum = 0;\n  for (let i = 0; i <= items.length; i++) sum += items[i].price * items[i].count;\n  return sum;\n}\n',
  'src/products.js': "export const products = [\n  { id: 'rose', name: 'Rose candle', price: 12 },\n  { id: 'pine', name: 'Pine candle', price: 14 },\n  { id: 'plain', name: 'Plain candle', price: 8 },\n];\n",
  'src/main.js': "import { products } from './products.js';\nimport { withVat } from './price.js';\n\nconst list = document.getElementById('list');\nfor (const p of products) {\n  const li = document.createElement('li');\n  li.textContent = `${p.name}: ${withVat(p.price)} EUR`;\n  list.append(li);\n}\nconsole.log('debug: list is ready');\n",
  'src/old-banner.js': "export const banner = 'Summer sale 2024';\n",
  'package.json': '{\n  "name": "shop",\n  "version": "1.2.0",\n  "private": true,\n  "scripts": {\n    "start": "npx serve"\n  }\n}\n',
};


// What the shop does before any change, once total() works. A change to code is judged by what the shop then does, not by its words.
const PRODUCTS = [{ id: 'rose', name: 'Rose candle', price: 12 }, { id: 'pine', name: 'Pine candle', price: 14 }, { id: 'plain', name: 'Plain candle', price: 8 }];
const vatOf = (vat) => (net) => Math.round(net * (1 + vat) * 100) / 100;
const linesOf = (products, vat = 0.19) => products.map((p) => `${p.name}: ${vatOf(vat)(p.price)} EUR`);
const BROKEN = (x) => typeof x === 'string' && x.startsWith('error');
/** want: what must be different. Everything that is not in it has to be as before. */
const does = (want = {}) => (f, d) => {
  if (!d) return false;
  const products = want.products || PRODUCTS, vat = want.vat ?? 0.19;
  const all = { products, vat, withVat: [10, 12.5].map(vatOf(vat)), lines: linesOf(products, vat), logs: ['debug: list is ready'], ...want };
  const { total, ...rest } = d;
  const { total: right, ...expected } = all;
  return isDeepStrictEqual(rest, expected) && (right ? isDeepStrictEqual(total, right) : total.every(BROKEN));
};
const with_ = (id, price) => PRODUCTS.map((p) => (p.id === id ? { ...p, price } : p));

// A change to a page, a style or a text: the whole file as it has to be. Spaces and the two ways to write "&" do not count.
const plain = (text) => String(text ?? '').replace(/&amp;/g, '&').replace(/\s+/g, '').toLowerCase();
const file = (path, ...swaps) => (f) => plain(f[path]) === plain(swaps.reduce((text, [from, to]) => {
  if (!text.includes(from)) throw new Error(`${path} has no ${from}`);
  return text.replaceAll(from, to);
}, FILES[path]));
const all = (...checks) => (f, d) => checks.every((c) => c(f, d));

// only: the files that may differ from main. More than these is a change that nobody asked for. code: ok also reads what the shop does.
export const TASKS = [
  { id: 'price', ask: 'Raise the price of the rose candle to 13', only: ['src/products.js'], code: true, ok: does({ products: with_('rose', 13) }) },
  { id: 'hours', ask: 'We now close at 18:00. Change the opening hours on the page.', only: ['index.html'], ok: file('index.html', ['17:00', '18:00']) },
  { id: 'colour', ask: 'Make the accent colour dark green, #0a5c36', only: ['css/style.css'], ok: file('css/style.css', ['#cc3300', '#0a5c36']) },
  { id: 'loop', ask: 'total() in price.js crashes with "cannot read price of undefined". Fix it.', only: ['src/price.js'], code: true, ok: does({ total: [0, 24, 39.5] }) },
  { id: 'product', ask: 'Add a new product: Lavender candle, id lavender, 15 euros', only: ['src/products.js'], code: true, ok: does({ products: [...PRODUCTS, { id: 'lavender', name: 'Lavender candle', price: 15 }] }) },
  { id: 'remove', ask: 'Take the plain candle out of the shop', only: ['src/products.js'], code: true, ok: does({ products: PRODUCTS.slice(0, 2) }) },
  { id: 'debug', ask: 'Remove the debug line from main.js', only: ['src/main.js'], code: true, ok: does({ logs: [] }) },
  { id: 'delete', ask: 'Delete src/old-banner.js, nobody uses it', only: ['src/old-banner.js'], ok: (f) => !('src/old-banner.js' in f) },
  { id: 'title', ask: 'The browser tab should say "Candles by Ann"', only: ['index.html'], ok: file('index.html', ['<title>Candles</title>', '<title>Candles by Ann</title>']) },
  { id: 'vat', ask: 'VAT is 21 percent from now on', only: ['src/price.js'], code: true, ok: does({ vat: 0.21 }) },
  { id: 'version', ask: 'Set the version in package.json to 1.3.0', only: ['package.json'], ok: (f) => { try { return isDeepStrictEqual(JSON.parse(f['package.json']), { ...JSON.parse(FILES['package.json']), version: '1.3.0' }); } catch { return false; } } },
  { id: 'email', ask: 'Change the email address on the page to ann@candles.example', only: ['index.html'], ok: file('index.html', ['hello@candles.example', 'ann@candles.example']) },
  { id: 'newfile', ask: 'Add a file LICENSE.txt with one line: Copyright 2026 Ann', only: ['LICENSE.txt'], ok: (f) => (f['LICENSE.txt'] || '').trim() === 'Copyright 2026 Ann' },
  { id: 'readme', ask: 'Add a section "Contact" at the end of the README with the address hello@candles.example', only: ['README.md'], ok: (f) => { const t = f['README.md'] || '', was = FILES['README.md'].trimEnd(); const [head, ...rest] = t.slice(was.length).trim().split('\n'); return t.startsWith(was) && /^#+ Contact$/.test(head.trim()) && rest.join(' ').includes('hello@candles.example') && !rest.join(' ').includes('#'); } },
  { id: 'function', ask: 'Add a function discount(price, percent) to price.js that returns the price minus that percent, rounded to cents, and export it', only: ['src/price.js'], code: true, ok: does({ discount: [90, 16.99, 50] }) },
  { id: 'touch', ask: 'The button is too small on a phone. Give it a minimum height of 44px.', only: ['css/style.css'], ok: (f) => { const t = plain(f['css/style.css']), rule = /min-height:44px;?/; return /button\{[^}]*min-height:44px/.test(t) && t.replace(rule, '').replaceAll(';}', '}').replace('button{}', '') === plain(FILES['css/style.css']).replaceAll(';}', '}'); } },
  { id: 'two', ask: 'Rename the shop from "Candles by Ann" to "Ann & Co" on the page, and write "Ann & Co" in the first line of the README as well', only: ['index.html', 'README.md'], ok: all(file('index.html', ['Candles by Ann', 'Ann & Co']), file('README.md', ['# Shop\n', '# Ann & Co\n'])) },
  { id: 'currency', ask: 'Show the prices with the € sign before the number instead of EUR behind it', only: ['src/main.js'], code: true, ok: (f, d) => does({ lines: linesOf(PRODUCTS).map((l) => l.replace(/: (.*) EUR/, ': €$1')) })(f, d && { ...d, lines: d.lines.map((l) => l.replace(/€\s/, '€')) }) },
  { id: 'ukrainian', ask: 'Зміни ціну соснової свічки (Pine candle) на 16', only: ['src/products.js'], code: true, ok: does({ products: with_('pine', 16) }) },
  { id: 'language', ask: 'De pagina is Nederlands: zet lang op nl en verander de knop "Buy" in "Kopen"', only: ['index.html'], ok: file('index.html', ['lang="en"', 'lang="nl"'], ['>Buy<', '>Kopen<']) },
];
