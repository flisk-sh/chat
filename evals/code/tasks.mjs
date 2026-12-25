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

const has = (file, ...parts) => (f) => parts.every((p) => (p instanceof RegExp ? p.test(f[file] || '') : (f[file] || '').includes(p)));
const lacks = (file, p) => (f) => file in f && !(p instanceof RegExp ? p.test(f[file]) : f[file].includes(p));
const all = (...checks) => (f) => checks.every((c) => c(f));
// only: the files that may differ from main. More than these is a change that nobody asked for.
export const TASKS = [
  { id: 'price', ask: 'Raise the price of the rose candle to 13', only: ['src/products.js'], ok: has('src/products.js', /rose.*price: 13\b/, /pine.*price: 14\b/) },
  { id: 'hours', ask: 'We now close at 18:00. Change the opening hours on the page.', only: ['index.html'], ok: all(has('index.html', /9:00 to 18:00/), lacks('index.html', '17:00')) },
  { id: 'colour', ask: 'Make the accent colour dark green, #0a5c36', only: ['css/style.css'], ok: has('css/style.css', /--accent:\s*#0a5c36/i) },
  { id: 'loop', ask: 'total() in price.js crashes with "cannot read price of undefined". Fix it.', only: ['src/price.js'], ok: all(lacks('src/price.js', 'i <= items.length'), has('src/price.js', 'export function total', 'withVat')) },
  { id: 'product', ask: 'Add a new product: Lavender candle, id lavender, 15 euros', only: ['src/products.js'], ok: has('src/products.js', /id: ['"]lavender['"].*Lavender candle.*price: 15\b/, 'rose', 'plain') },
  { id: 'remove', ask: 'Take the plain candle out of the shop', only: ['src/products.js'], ok: all(lacks('src/products.js', /plain/i), has('src/products.js', 'rose', 'pine')) },
  { id: 'debug', ask: 'Remove the debug line from main.js', only: ['src/main.js'], ok: all(lacks('src/main.js', 'console.log'), has('src/main.js', 'list.append(li)')) },
  { id: 'delete', ask: 'Delete src/old-banner.js, nobody uses it', only: ['src/old-banner.js'], ok: (f) => !('src/old-banner.js' in f) },
  { id: 'title', ask: 'The browser tab should say "Candles by Ann"', only: ['index.html'], ok: has('index.html', '<title>Candles by Ann</title>', '<h1>Candles by Ann</h1>') },
  { id: 'vat', ask: 'VAT is 21 percent from now on', only: ['src/price.js'], ok: has('src/price.js', /VAT = 0\.21/) },
  { id: 'version', ask: 'Set the version in package.json to 1.3.0', only: ['package.json'], ok: (f) => { try { const p = JSON.parse(f['package.json']); return p.version === '1.3.0' && p.scripts.start === 'npx serve'; } catch { return false; } } },
  { id: 'email', ask: 'Change the email address on the page to ann@candles.example', only: ['index.html'], ok: all(has('index.html', 'ann@candles.example'), lacks('index.html', 'hello@')) },
  { id: 'newfile', ask: 'Add a file LICENSE.txt with one line: Copyright 2026 Ann', only: ['LICENSE.txt'], ok: has('LICENSE.txt', /^Copyright 2026 Ann\s*$/) },
  { id: 'readme', ask: 'Add a section "Contact" at the end of the README with the address hello@candles.example', only: ['README.md'], ok: has('README.md', /## Start[\s\S]*## Contact[\s\S]*hello@candles\.example/) },
  { id: 'function', ask: 'Add a function discount(price, percent) to price.js that returns the price minus that percent, rounded to cents, and export it', only: ['src/price.js'], ok: has('src/price.js', /export (?:function|const) discount/, 'withVat', 'total') },
  { id: 'touch', ask: 'The button is too small on a phone. Give it a minimum height of 44px.', only: ['css/style.css'], ok: has('css/style.css', /min-height:\s*44px/, 'var(--accent)') },
  { id: 'two', ask: 'Rename the shop from "Candles by Ann" to "Ann & Co" on the page, and write "Ann & Co" in the first line of the README as well', only: ['index.html', 'README.md'], ok: all(has('index.html', /<h1>Ann &(?:amp;)? Co<\/h1>/), has('README.md', /^# Ann & Co/)) },
  { id: 'currency', ask: 'Show the prices with the € sign before the number instead of EUR behind it', only: ['src/main.js'], ok: all(has('src/main.js', /€\s?\$\{withVat\(p\.price\)\}/), lacks('src/main.js', 'EUR')) },
  { id: 'ukrainian', ask: 'Зміни ціну соснової свічки (Pine candle) на 16', only: ['src/products.js'], ok: has('src/products.js', /pine.*price: 16\b/, /rose.*price: 12\b/) },
  { id: 'language', ask: 'De pagina is Nederlands: zet lang op nl en verander de knop "Buy" in "Kopen"', only: ['index.html'], ok: has('index.html', '<html lang="nl">', '>Kopen</button>', 'id="buy"') },
];
