import { describe, expect, test } from 'bun:test';
import { embedCsp, chatPage } from '../src/app-page.js';
import { keepInWindow, leavesWindow } from '../web/src/embed.js';

describe('the chat as a window inside Grow (/embed)', () => {
  test('only grow, analytics, founder and platform may frame it', () => {
    const csp = embedCsp("default-src 'none'; frame-ancestors https://analytics.flisk.si; base-uri 'none'");
    expect(csp).toContain('frame-ancestors https://grow.flisk.si https://analytics.flisk.si https://founder.flisk.si https://platform.flisk.si;');
    expect(csp).not.toMatch(/frame-ancestors[^;]*\*/);
    expect(csp).toContain("base-uri 'none'");
  });

  test('the embedded page has no bar and no Earth, and says it is embedded', () => {
    const t = chatPage({ embed: true, theme: 'system' });
    expect(t).toContain('"embed":true');
    expect(t).not.toContain('assets/bar.js');
    expect(t).not.toContain('id="earth"');
  });

  test('the normal page keeps its bar and Earth', () => {
    const t = chatPage({});
    expect(t).toContain('assets/bar.js');
    expect(t).toContain('id="earth"');
    expect(t).toContain('"embed":false');
  });
});

describe('the embed listens to the sites that frame it', () => {
  test('grow, founder and platform may send context or fill the box; nobody else', async () => {
    const { APP_JS } = await import('../src/app.generated.js');
    for (const s of ['https://grow.flisk.si', 'https://founder.flisk.si', 'https://platform.flisk.si', 'chat:fill', 'chat:context', 'grow:context']) expect(APP_JS).toContain(s);
  });
});

describe('a link in the window', () => {
  const here = 'https://chat.flisk.si/embed';
  const link = (href, over = {}) => ({ href, target: '', hasAttribute: (n) => n in over, closest() { return this; }, ...over });

  test('opens in a tab of its own when it leaves the page', () => {
    for (const to of ['https://chat.flisk.si/auth/start?utm_source=chat', 'https://flisk.si/privacy/', 'https://chat.flisk.si/']) expect(leavesWindow(link(to), here)).toBe(true);
    for (const to of [here + '#x', 'blob:https://chat.flisk.si/1', 'mailto:a@example.com']) expect(leavesWindow(link(to), here)).toBe(false);
    expect(leavesWindow(link('https://flisk.si/', { target: '_blank' }), here)).toBe(false);
    expect(leavesWindow(link('https://chat.flisk.si/file', { download: '' }), here)).toBe(false);
    expect(leavesWindow(null, here)).toBe(false);
  });

  test('to sign in: the person is known once the sign-in is finished, not on a look back halfway, and also from the second press', async () => {
    const on = {};
    let known = 0, named = false;
    const doc = { visibilityState: 'visible', addEventListener: (n, f) => { on[n] = f; }, removeEventListener: (n) => { delete on[n]; } };
    const stop = keepInWindow(() => { known++; }, { doc, loc: { href: here, origin: 'https://chat.flisk.si' }, signedIn: async () => named });
    const a = link('https://chat.flisk.si/auth/start'), other = link('https://chat.flisk.si/privacy');
    named = true;
    on.click({ target: other });
    await on.visibilitychange();
    expect(known).toBe(0);
    named = false;
    on.click({ target: a });
    expect(a).toMatchObject({ target: '_blank', rel: 'noopener' });
    await on.visibilitychange();
    expect(known).toBe(0);
    named = true;
    await on.visibilitychange();
    await on.visibilitychange();
    expect(known).toBe(1);
    on.click({ target: a });
    await on.visibilitychange();
    expect(known).toBe(2);
    stop();
    expect(Object.keys(on)).toEqual([]);
  });
});
