// Turns the pages of tasks.mjs into photos: paper on a desk, at an angle, with a shadow and grain, the size a phone takes.
//   bun evals/homework/render.mjs [--only=lab-1,lab-2]      writes evals/homework/pages, small JPEGs that are kept in the repository
import { mkdirSync, writeFileSync } from 'node:fs';
import { LAB, PAGES } from './tasks.mjs';

const CSS = `*{box-sizing:border-box}body{margin:0;width:1200px;height:1600px;overflow:hidden;background:#6b5442;position:relative;font:27px/1.5 "Times New Roman",Georgia,serif;color:#1d1d1f}
.desk{position:absolute;inset:0;background:repeating-linear-gradient(92deg,#7a5f4a 0 60px,#705642 60px 64px,#80654f 64px 150px)}
.paper{position:absolute;left:70px;top:60px;width:1060px;height:1480px;background:#f6f3ea;padding:64px 72px;box-shadow:0 12px 40px #0008;transform-origin:50% 50%}
.tilt .paper{transform:perspective(2600px) rotateX(9deg) rotateY(-7deg) rotateZ(2.4deg) scale(.96)}
.dark .paper{transform:perspective(2000px) rotateX(16deg) rotateY(10deg) rotateZ(-6deg) scale(.88)}
.desk-look .paper{transform:rotate(-.8deg)}
.sheet{position:absolute;width:545px;height:745px;background:#f8f6ef;padding:34px 38px;box-shadow:0 6px 18px #0007;font-size:23px}
h2{font-size:34px;margin:0 0 18px}h3{font-size:28px;margin:0 0 16px}.sheet h3{font-size:25px}p{margin:0 0 16px}ol{margin:0 0 16px;padding-left:36px}.in{padding-left:40px}.s{font-size:22px}
table{border-collapse:collapse;margin:0 0 18px}td,th{border:2px solid #333;padding:9px 20px;text-align:center;height:46px;min-width:90px;font-size:24px}
svg{display:block;margin:0 0 10px}svg path,svg circle{fill:none;stroke:#1d1d1f;stroke-width:2.6}svg .f{fill:#1d1d1f}svg text{font:italic 26px "Times New Roman",serif;fill:#1d1d1f}svg text.s{font-size:22px}
.light,.grain{position:absolute;inset:0;pointer-events:none}.light{background:linear-gradient(118deg,#fff2 0,#0000 38%,#0003 100%)}
.dark .light{background:radial-gradient(ellipse at 28% 22%,#0002 0,#000a 95%);}.grain{opacity:.16;mix-blend-mode:multiply}`;
const GRAIN = `<svg class="grain" style="margin:0" width="1200" height="1600"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="7"/><feColorMatrix type="saturate" values="0"/></filter><rect width="1200" height="1600" filter="url(#n)"/></svg>`;
const TILT = [-1.6, 1.2, 0.8, -1.1];

export function pageHtml(p) {
  const body = p.sheets
    ? p.sheets.map((h, i) => `<div class="sheet" style="left:${40 + (i % 2) * 572}px;top:${40 + Math.floor(i / 2) * 772}px;transform:rotate(${TILT[i]}deg)">${h}</div>`).join('')
    : `<div class="paper">${p.html}</div>`;
  return `<!doctype html><html lang="uk"><meta charset="utf-8"><style>${CSS}</style><body class="${p.look === 'desk' ? 'desk-look' : p.look}"><div class="desk"></div>${body}<div class="light"></div>${GRAIN}</body></html>`;
}

// scale 1 is 1200 x 1600; 2 is 2400 x 3200, as heavy as a phone photo.
export async function renderPages(browser, { scale = 1, quality = 72, pages = PAGES } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 1600 }, deviceScaleFactor: scale });
  try {
    return await Promise.all(pages.map(async (p) => {
      const tab = await ctx.newPage();
      await tab.setContent(pageHtml(p));
      return { name: `${p.id}.jpg`, mimeType: 'image/jpeg', buffer: await tab.screenshot({ type: 'jpeg', quality }) };
    }));
  } finally { await ctx.close(); }
}

if (import.meta.main) {
  const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
  const { chromium } = await import('playwright');
  const dir = new URL('./pages/', import.meta.url);
  mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), args: ['--disable-features=MacAppCodeSignClone'] });
  try { for (const f of await renderPages(browser, { scale: 1.3, quality: 62, pages: [...PAGES, ...LAB.pages].filter((p) => !only || only.includes(p.id)) })) { writeFileSync(new URL(f.name, dir), f.buffer); console.log(f.name, Math.round(f.buffer.length / 1024), 'KB'); } }
  finally { await browser.close(); }
}
