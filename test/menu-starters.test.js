// The + menu chips Website, Search and Maps put a starter sentence in the composer. One more word must be enough for the
// finished sentence to go to the right place, and the cursor must sit after the starter text.
import { expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { appAsset, chatPage } from '../src/app-page.js';
import { COUNTER_ASKS, STARTERS, withStarter } from '../web/src/plus-starters.js';
import { caretToEnd } from '../web/src/Modes.jsx';
import { parseConnectorCommand } from '../web/src/connector-commands.js';
import { parseVoiceCommand } from '../web/src/voice-commands.js';
import { asksToBuild } from '../src/prompt.js';
import { BUILD } from '../src/answer.js';
import { wantsLookup } from '../src/lookup.js';

const menu = readFileSync(new URL('../web/src/PlusMenu.jsx', import.meta.url), 'utf8');
const app = readFileSync(new URL('../web/src/App.jsx', import.meta.url), 'utf8');

test('the chips fill the composer with the starters, not with their own copies', () => {
  expect(menu).toContain('onAsk(STARTERS.website)');
  expect(menu).toContain('onAsk(STARTERS.search)');
  expect(menu).toContain('onAsk(STARTERS.maps)');
  expect(menu).toContain('onAsk(STARTERS.weather)');
  for (const s of Object.values(STARTERS)) expect(s.endsWith(' ')).toBe(true);
});

test('Search: the starter and one word runs the web search connector', () => {
  expect(parseConnectorCommand(STARTERS.search.trim())).toBeNull();
  expect(parseConnectorCommand(STARTERS.search + 'Bled')).toMatchObject({ id: 'search', live: true, args: { cmd: 'web-search', query: 'Bled' } });
});

test('Maps: the starter and one word runs the maps connector', () => {
  expect(parseConnectorCommand(STARTERS.maps.trim())).toBeNull();
  expect(parseConnectorCommand(STARTERS.maps + 'Bled')).toMatchObject({ id: 'maps', live: true, args: { cmd: 'find-place', query: 'Bled' } });
  expect(STARTERS.maps).not.toMatch(/here/i);
});

test('Weather: the starter and one word runs the weather connector', () => {
  expect(parseConnectorCommand(STARTERS.weather.trim())).toBeNull();
  expect(parseConnectorCommand(STARTERS.weather + 'Bled')).toMatchObject({ id: 'weather', live: true, args: { cmd: 'forecast', place: 'Bled' } });
});

test('Website: the starter and one word is a build, not a connector, a voice command or a web lookup', () => {
  const said = STARTERS.website + 'coffee';
  expect(asksToBuild(said)).toBe(true);
  expect(BUILD.test(said)).toBe(true);
  expect(wantsLookup(said, { building: asksToBuild(said) })).toBe(false);
  expect(parseConnectorCommand(said)).toBeNull();
  expect(parseVoiceCommand(said)).toBeNull();
});

test('the cursor goes after the starter text, in a textarea and in a contenteditable', () => {
  const ta = { value: STARTERS.search, setSelectionRange(a, b) { this.at = [a, b]; } };
  caretToEnd(ta);
  expect(ta.at).toEqual([STARTERS.search.length, STARTERS.search.length]);
  const calls = [];
  const range = { selectNodeContents: (n) => calls.push(['select', n]), collapse: (toStart) => calls.push(['collapse', toStart]) };
  const sel = { removeAllRanges: () => calls.push(['clear']), addRange: (r) => calls.push(['add', r === range]) };
  const el = {};
  caretToEnd(el, { getSelection: () => sel, createRange: () => range });
  expect(calls).toEqual([['select', el], ['collapse', false], ['clear'], ['add', true]]);
  expect(app).toContain('setValue((v) => withStarter(t, v)); focusComposerEnd();');
});

test('a chip keeps the words already typed, and another chip only changes the starter', () => {
  expect(withStarter(STARTERS.search, '')).toBe(STARTERS.search);
  expect(withStarter(STARTERS.search, 'castles in Slovenia')).toBe('Search the web for castles in Slovenia');
  expect(withStarter(STARTERS.maps, 'Search the web for castles')).toBe('Find place castles');
  expect(withStarter(STARTERS.maps, STARTERS.maps)).toBe(STARTERS.maps);
  expect(withStarter(COUNTER_ASKS.image, 'a red fox')).toBe('Draw a picture of a red fox');
  expect(withStarter(STARTERS.search, 'Draw a picture of a red fox')).toBe('Search the web for a red fox');
  expect(withStarter(STARTERS.maps, STARTERS.search.trim())).toBe(STARTERS.maps);
});

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
test.skipIf(!existsSync(executablePath) || !existsSync(new URL('../web/dist/app.js', import.meta.url)))(
  'on a phone and on a computer a chip keeps the typed words and leaves the cursor in the message box',
  async () => {
    const browser = await chromium.launch({ executablePath });
    try {
      for (const phone of [true, false]) {
        const context = await browser.newContext({ viewport: { width: phone ? 390 : 1280, height: 844 }, hasTouch: phone, isMobile: phone });
        const page = await context.newPage();
        await page.route('**/*', async (route) => {
          const url = new URL(route.request().url());
          if (url.hostname === 'localhost') {
            if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: chatPage({ login: 'ada' }) });
            const asset = appAsset(url.pathname);
            if (asset) return route.fulfill({ contentType: asset.headers.get('content-type'), body: Buffer.from(await asset.arrayBuffer()) });
          }
          return route.fulfill({ json: {} });
        });
        await page.goto('http://localhost/');
        const box = page.locator('.astryx-chat-composer-input [contenteditable]');
        await box.click();
        await page.keyboard.type('castles');
        await page.locator('.astryx-chat-composer button[aria-haspopup]').first().click();
        await page.getByRole('button', { name: 'Search', exact: true }).last().click();
        await page.waitForTimeout(1000); // the sheet slides away, then it gives focus back
        await page.keyboard.type(' in Bled');
        expect(await box.innerText(), phone ? 'phone' : 'computer').toBe('Search the web for castles in Bled');
        await context.close();
      }
    } finally { await browser.close(); }
  },
  60000,
);
