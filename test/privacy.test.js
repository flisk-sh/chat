import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { handle } from '../src/index.js';
import { markdownToHtml } from '../src/markdown-lite.js';
import { AI_NOTICE } from '../web/src/ai-notice.js';
import { AR } from '../src/i18n-ar.js';
import { DA } from '../src/i18n-da.js';
import { DE } from '../src/i18n-de.js';
import { ES } from '../src/i18n-es.js';
import { FR } from '../src/i18n-fr.js';
import { HI } from '../src/i18n-hi.js';
import { JA } from '../src/i18n-ja.js';
import { NL } from '../src/i18n-nl.js';
import { TR } from '../src/i18n-tr.js';
import { UK as UK_FILE } from '../src/i18n-uk.js';
import { UK } from '../src/i18n.js';
import { ZH } from '../src/i18n-zh.js';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const PRIVACY = read('PRIVACY.md');
const TABLES = [...read('schema.sql').matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/g)].map((m) => m[1]);

describe('the privacy page', () => {
  test('names every table of the database, and each with a time or a reason', () => {
    expect(TABLES.length).toBeGreaterThanOrEqual(16);
    for (const table of TABLES) {
      const line = PRIVACY.split('\n').find((l) => l.startsWith(`- \`${table}\`:`));
      expect(line, `${table} is not described in PRIVACY.md`).toBeTruthy();
      expect(line, `${table} has no end date or reason`).toMatch(/\d+ (days?|hours?)|until|ends|deleted|a year|\bkept\b/i);
    }
  });

  test('is written by hand: no GEL marker, and it does not say "not found in the code"', () => {
    expect(PRIVACY).not.toContain('gel:privacy');
    expect(PRIVACY).not.toMatch(/not found in the code/i);
    expect(PRIVACY).not.toMatch(/GDPR[- ]compliant|ISO ?27001 certified/i);
  });

  test('lists every cookie the Worker sets', () => {
    const code = ['src/index.js', 'src/session.js', 'src/connect-thor.js'].map(read).join('\n');
    for (const name of new Set([...code.matchAll(/['`](__Host-chat_\w+|chat_theme|chat_sess)[=']/g)].map((m) => m[1]).concat('__Host-flisk_chat', '__Host-flisk_chat_state'))) expect(PRIVACY, `${name} is not in PRIVACY.md`).toContain(`\`${name}\``);
  });

  test('GET /privacy serves it, the file is served as it is, and a tag in the text cannot get through', async () => {
    const env = { PUBLIC_ORIGIN: 'https://chat.test' };
    const page = await handle(new Request('https://chat.test/privacy'), env);
    expect(page.status).toBe(200);
    expect(page.headers.get('set-cookie')).toBeNull();
    const html = await page.text();
    expect(html).toContain('<h1>Privacy</h1>');
    expect(html).toContain('<code>sites</code>');
    const raw = await handle(new Request('https://chat.test/PRIVACY.md'), env);
    expect(await raw.text()).toBe(PRIVACY);
    expect(markdownToHtml('- <script>alert(1)</script> [x](javascript:alert(1))')).not.toContain('<script>');
    expect(markdownToHtml('[x](javascript:alert(1))')).not.toContain('<a ');
  });

  test('the chat page links to it', () => {
    expect(read('web/src/App.jsx')).toContain('href="/privacy"');
  });
});

describe('AI notice (EU AI Act Article 50)', () => {
  test('is on the start screen and in the voice talk, and in every language the page has', () => {
    expect(AI_NOTICE).toMatch(/AI/);
    expect(read('web/src/App.jsx')).toContain('{AI_NOTICE}');
    expect(read('web/src/Oracle.jsx')).toContain('{AI_NOTICE}');
    const dictionaries = { ar: AR, da: DA, de: DE, es: ES, fr: FR, hi: HI, ja: JA, nl: NL, tr: TR, uk: UK, 'uk (file)': UK_FILE, zh: ZH };
    for (const [lang, dict] of Object.entries(dictionaries)) {
      expect(dict[AI_NOTICE], `no ${lang} translation of the AI notice`).toBeTruthy();
      expect(dict[AI_NOTICE]).not.toBe(AI_NOTICE);
      expect(dict.Privacy, `no ${lang} translation of "Privacy"`).toBeTruthy();
    }
  });
});
