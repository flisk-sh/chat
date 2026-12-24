import { describe, expect, it } from 'bun:test';
import { appPage } from '../src/page.js';
import { icon } from '../src/icons.js';
import { ICON_LIST } from '../src/icon-list.js';

function svgAt() {
  const html = String(appPage({ login: 'x' }));
  const start = html.indexOf('let svgN=');
  const src = html.slice(start, html.indexOf('const tile=', start));
  return new Function(`${src}; return svgAt;`)();
}

const ids = (s) => [...s.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
const refs = (s) => [...s.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]);

describe('icons drawn by the page script', () => {
  it('give each copy of the wolf icon its own gradient id', () => {
    const at = svgAt();
    const wolf = icon('wolf', 10);
    const a = at(wolf, 24);
    const b = at(wolf, 28);
    expect(ids(a).length).toBeGreaterThan(0);
    expect(ids(a).some((id) => ids(b).includes(id))).toBe(false);
    expect(refs(a).every((r) => ids(a).includes(r))).toBe(true);
    expect(refs(b).every((r) => ids(b).includes(r))).toBe(true);
  });
  it('leave no id twice on the page, so a hidden copy cannot take the colours of a visible one', () => {
    const all = ids(String(appPage({ login: 'x' })).replace(/<script[\s\S]*?<\/script>/g, '')).filter((id) => /-(bg|rim|shine|frost|glass|rose|violet|green|teal|blue|sun)(-|$)/.test(id));
    expect(all.length).toBeGreaterThan(0);
    expect(all.filter((id, i) => all.indexOf(id) !== i)).toEqual([]);
  });
  it('come from flisk-emoji, without a name, and keep their ids apart by size', () => {
    for (const name of Object.keys(ICON_LIST)) {
      const a = icon(name, 16), b = icon(name, 26);
      expect(a).not.toContain('aria-label');
      expect(refs(a).every((r) => ids(a).includes(r))).toBe(true);
      expect(ids(a).some((id) => ids(b).includes(id))).toBe(false);
    }
  });
});
