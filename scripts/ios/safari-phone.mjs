// The real Safari of an iPhone in the iOS Simulator opens the page, presses + and looks at what a person sees (docs/adr/0018).
//   UDID=<booted simulator> bun scripts/ios/safari-phone.mjs [address]      (screenshots go to iphone-shots/)
// Without an address it serves this checkout itself, with no keys and no network, so a pull request is tested before it is live.
// safaridriver drives it: `sudo safaridriver --enable` once on the Mac.
// Exit code 0: the page is right. 1: it is not. 75: Safari never opened the page, so nothing is known about it.
import {mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {handle} from '../../src/index.js';
import {newAnonLogin} from '../../src/session.js';
import {makeSession} from '../../test/sessions.js';
import {overlaps} from '../phone-overlaps.mjs';

const PORT = 8787, DRIVER = 4723;
const address = process.argv[2] || '', out = 'iphone-shots', shotName = (process.env.SHOT || 'iphone').replace(/[^\w-]/g, '');
mkdirSync(out, {recursive: true});
const USAGE = {usage: [{key: 'pictures', used: 0, limit: 6}, {key: 'tasks', used: 10, limit: 10}, {key: 'talk', used: 0, limit: 30}, {key: 'computer', used: 0, limit: 10}]};

let server;
if (!address) {
  const env = {PUBLIC_ORIGIN: `https://localhost:${PORT}`, SESSION_SECRET: 'test-only', HOMEWORK: '0'};
  const cookie = (await makeSession(env, newAnonLogin())).split(';')[0];
  server = Bun.serve({port: PORT, async fetch(req) {
    const path = new URL(req.url).pathname;
    if (path === '/settings/data') return Response.json(USAGE);
    if (path.startsWith('/api/')) return Response.json({});
    // Asked as https, as Cloudflare does: a plain http request is sent on to an https address, which this small server does not have.
    // Chat sends http to https, so it is told that the page came by https. Until 2026-12-24 every run got that redirect and no page.
    const res = await handle(new Request(req.url.replace(/^http:/, 'https:'), {headers: {cookie}}), env, {fetchImpl: async () => Response.json({})});
    const headers = new Headers(res.headers);
    headers.delete('content-security-policy'); headers.delete('strict-transport-security');
    return new Response(res.body, {status: res.status, headers});
  }});
}
const OWN = `http://localhost:${PORT}/uk/?homework=try`;
const page = address || OWN;
if (server) {
  const own = await fetch(OWN, {redirect: 'manual'});
  if (own.status !== 200) throw new Error(`the test server gives ${own.status} ${own.headers.get('location') || ''} in place of the page`);
}

const driver = Bun.spawn(['safaridriver', '-p', String(DRIVER)], {stdout: 'inherit', stderr: 'inherit'});
// The first Safari of a cold CI Mac took longer than three minutes to answer (2026-12-24), and the error did not say which call it was.
const call = async (method, path, body) => {
  const res = await fetch(`http://localhost:${DRIVER}${path}`, {method, body: body && JSON.stringify(body), headers: {'content-type': 'application/json'}, signal: AbortSignal.timeout(420_000)})
    .catch((e) => { throw new Error(`${method} ${path}: ${e.message}`); });
  const {value} = await res.json();
  if (value?.error) throw new Error(`${method} ${path}: ${value.error}: ${value.message}`);
  return value;
};
const problems = [];
let session, opened = false, notOpened;
try {
  // The first start on a CI Mac took longer than 10 seconds.
  let ready = false;
  for (let i = 0; i < 240 && !ready && driver.exitCode === null; i++) { ready = await fetch(`http://localhost:${DRIVER}/status`).then((r) => r.ok, () => false); if (!ready) await Bun.sleep(500); }
  if (!ready) throw new Error(`safaridriver did not answer in two minutes (exit code ${driver.exitCode})`);
  // A simulator that has just started is sometimes too slow for Safari: ask again, twice at most.
  let made;
  for (let i = 0; !made; i++) {
    try { made = await call('POST', '/session', {capabilities: {alwaysMatch: {browserName: 'safari', platformName: 'iOS', 'safari:useSimulator': true, 'safari:deviceUDID': process.env.UDID}}}); }
    catch (e) { if (i === 2 || !/timed out|never became ready/i.test(e.message)) throw e; console.log('Safari did not start, asked again: ' + e.message.slice(0, 120)); }
  }
  session = '/session/' + made.sessionId;
  const js = (fn) => call('POST', session + '/execute/sync', {script: `return (${fn})()`, args: []});
  const until = async (what, fn) => { for (let i = 0; i < 180; i++) { if (await js(fn)) return; await Bun.sleep(1000); }
    // What is there in its place: the log is often all that a person can open.
    await shot('stuck').catch(() => {});
    console.log('STUCK ' + JSON.stringify(await js(() => ({size: innerWidth + 'x' + innerHeight, focus: document.activeElement?.outerHTML.slice(0, 160), dialogs: [...document.querySelectorAll('dialog')].map((d) => [d.open, d.className.slice(0, 40), d.querySelectorAll('button').length]), popovers: [...document.querySelectorAll('[popover]')].filter((p) => p.matches(':popover-open')).map((p) => p.innerText.slice(0, 80)), openers: [...document.querySelectorAll('.astryx-chat-composer button[aria-haspopup]')].map((b) => { const r = b.getBoundingClientRect(); return [b.getAttribute('aria-label'), b.getAttribute('aria-expanded'), Math.round(r.left), Math.round(r.top)]; })}))));
    throw new Error('never on the screen: ' + what); };
  const shot = async (name) => writeFileSync(join(out, `${shotName}-${name}.png`), Buffer.from(await call('GET', session + '/screenshot'), 'base64'));
  const press = async (css) => { const el = await call('POST', session + '/element', {using: 'css selector', value: css}); await call('POST', `${session}/element/${Object.values(el)[0]}/click`, {}); };

  await call('POST', session + '/url', {url: page});
  opened = true;   // from here on, whatever goes wrong is the page's
  await until('the message box', () => !!document.querySelector('.astryx-chat-composer'));
  await Bun.sleep(2500);
  await shot('start');
  const start = await js(() => {
    const box = (css) => { const r = document.querySelector(css)?.getBoundingClientRect(); return r && {top: r.top, bottom: r.bottom, height: r.height}; };
    const send = [...document.querySelectorAll('.astryx-chat-composer button')].pop().getBoundingClientRect();
    const over = document.elementFromPoint(send.left + send.width / 2, send.bottom - 6);
    return {size: innerWidth + 'x' + innerHeight, screen: screen.width + 'x' + screen.height, agent: navigator.userAgent, wide: document.documentElement.scrollWidth - innerWidth,
      bar: box('.chat-head'), title: box('.greet'), box: box('.astryx-chat-composer'), covers: over && !over.closest('.astryx-chat-composer') ? over.outerHTML.slice(0, 120) : ''};
  });
  console.log(JSON.stringify(start));
  if (start.wide > 1) problems.push(`the page is ${start.wide}px wider than the screen`);
  if (!start.title || start.title.top < start.bar.bottom - 1 || start.title.bottom > start.box.top) problems.push('the title is cut off');
  if (start.covers) problems.push('something lies over the send button: ' + start.covers);

  // On a slow CI Mac the driver's tap can last longer than the 600 ms of a touch and hold, and then + explains itself and does not open
  // (Tip.jsx). Every event of the tap is written down: `at` is when the finger did it, `seen` is when the page heard of it.
  await js(() => { window.tap = []; for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'touchstart', 'touchend', 'touchcancel', 'contextmenu', 'click']) addEventListener(type, (e) => window.tap.push({type, at: Math.round(e.timeStamp), seen: Math.round(performance.now())}), true); });
  await press('.astryx-chat-composer button[aria-haspopup]');
  await Bun.sleep(1500);
  const tap = await js(() => {
    const at = (types) => window.tap.find((e) => types.includes(e.type))?.at;
    const down = at(['pointerdown', 'touchstart']), up = at(['pointerup', 'touchend']);
    return {ms: down === undefined || up === undefined ? null : up - down, explains: !!document.querySelector('.peek-card'), events: window.tap};
  });
  console.log('TAP ' + JSON.stringify(tap));
  if (tap.explains) {
    if (typeof tap.ms === 'number' && tap.ms < 600) problems.push(`a tap of ${tap.ms} ms on + opened its explanation in place of the menu`);
    // A whole press, as a finger gives it: the card closes on the click, not on the pointerdown (Peek in Tip.jsx).
    await js(() => { const card = document.querySelector('.peek-card'); for (const type of ['pointerdown', 'pointerup']) card.dispatchEvent(new PointerEvent(type, {bubbles: true, cancelable: true})); card.click(); });
    await until('the end of the explanation', () => !document.querySelector('.peek-card'));
    await js(() => {
      const plus = document.querySelector('.astryx-chat-composer button[aria-haspopup]');
      for (const type of ['pointerdown', 'pointerup']) plus.dispatchEvent(new PointerEvent(type, {bubbles: true}));   // a new press, so the click is not taken for the end of the hold
      plus.click();
    });
  }
  await until('the + menu', () => document.querySelectorAll('dialog[open] .astryx-dropdown-menu button').length > 8);
  await Bun.sleep(2500);
  await shot('plus');
  const menu = await js(overlaps);
  problems.push(...menu.out);
  if (menu.count < 8) problems.push(`only ${menu.count} buttons in the + menu`);
  const row = await js(() => { const r = [...document.querySelectorAll('dialog[open] .astryx-dropdown-menu button')].find((b) => /Прикріпити файли|Attach files/.test(b.textContent)).getBoundingClientRect(); const on = document.elementFromPoint(r.left + 80, r.top + r.height / 2); return {bottom: r.bottom, screen: innerHeight, covers: on && !on.closest('.astryx-dropdown-menu') ? on.outerHTML.slice(0, 120) : ''}; });
  if (row.covers) problems.push('something lies over "Attach files": ' + row.covers);
  if (row.bottom > row.screen) problems.push(`"Attach files" ends ${Math.round(row.bottom - row.screen)}px below the screen`);
} catch (e) {
  if (opened) throw e;
  notOpened = e;
} finally {
  if (session) await call('DELETE', session).catch(() => {});
  driver.kill(); server?.stop(true);
}
if (notOpened) { console.error('NOT TESTED: Safari did not open the page: ' + notOpened.message); process.exit(75); }
if (problems.length) { console.error('FAIL\n- ' + problems.join('\n- ')); process.exit(1); }
console.log('PASS: the first screen and the + menu can be read');
process.exit(0);
