// Flisk Traces group 3d2e68afbb775816: the browser reports a last size change when the home page goes away, and the drawing read its parent.
import { test, expect, afterAll } from 'bun:test';
import { startStage } from '../web/src/home/stage.js';

const names = ['matchMedia', 'document', 'ResizeObserver', 'IntersectionObserver', 'addEventListener', 'getComputedStyle'];
const before = names.map((n) => [n, Object.getOwnPropertyDescriptor(globalThis, n)]);
afterAll(() => { for (const [n, d] of before) if (d) Object.defineProperty(globalThis, n, d); else delete globalThis[n]; });

test('a size change after the stage left the page draws nothing and does not throw', () => {
  let resized;
  const el = () => ({ style: { setProperty() { el.set++; } }, classList: { toggle() {}, add() {} }, setAttribute() {}, append() {}, replaceChildren() {}, remove() {},
    getBoundingClientRect: () => ({ left: 0, right: 10, top: 0, bottom: 10, width: 10, height: 10 }), querySelector: () => el() });
  el.set = 0;
  const put = (o) => { for (const [k, value] of Object.entries(o)) Object.defineProperty(globalThis, k, { value, configurable: true, writable: true }); };
  put({
    matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }),
    document: { createElementNS: el, createElement: el, head: { append() {} }, readyState: 'loading' },
    ResizeObserver: class { constructor(f) { resized = f; } observe() {} disconnect() {} },
    IntersectionObserver: class { observe() {} disconnect() {} },
    addEventListener() {},
    getComputedStyle: () => ({ direction: 'ltr' }),
  });
  const stage = { ...el(), parentElement: el(), querySelector: el, querySelectorAll: () => [el(), el()] };
  const stop = startStage(stage, ['red', 'blue']);
  const drawn = el.set;
  expect(drawn).toBeGreaterThan(0);
  resized();
  expect(el.set).toBeGreaterThan(drawn);
  const last = el.set;
  stage.parentElement = null;
  expect(() => resized()).not.toThrow();
  expect(el.set).toBe(last);
  stop();
});
