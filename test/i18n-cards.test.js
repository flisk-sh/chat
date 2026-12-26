import { expect, test } from 'bun:test';
import { langScript } from '../src/i18n-script.js';
import { i18nScript } from '../src/i18n.js';
import { approvePending } from '../web/src/connector-commands.js';
import { resetText } from '../web/src/events.js';
import { PLUGINS } from '../web/src/Plugins.jsx';

// The approve card, the daily limit, "Delete my data", the HEIC and Sign PDF dialogs and the toasts, on every translated page.
const SENTENCES = [
  'Waiting for your approval', 'Waiting for your approval:', 'Approve', 'Open it',
  'You used all 20 free tasks today.', "That's your 20 free tasks for today.", 'Use your own key for no limit, or wait.',
  ...[1, 60, 180, 3600, 18180].map((s) => `It resets at midnight UTC, in ${resetText(s * 1000)}.`),
  'Delete my data', 'Your data', 'What is stored',
  "Deletes everything chat stored under your login (pages, pictures, videos, saved keys and settings) and signs you out. Chats kept in this browser are cleared with this site's data in your browser.",
  'Delete everything chat stored under your login? This cannot be undone.',
  'Could not delete your data. Try again, or open an issue at github.com/flisk-sh/chat/issues.',
  '1. Install the app once', '2. Write one of these in a pull request comment', '3. Read the review',
  'Convert HEIC to JPEG', 'JPEG quality', 'High (95%)', 'Choose HEIC files', 'Choose other files', 'Converting to JPEG…', 'Download all (3 ZIP)',
  'No image provided.', 'This browser cannot decode that image.', 'Could not read that image. Try a HEIC, PNG, WebP, or JPEG file.',
  'This browser cannot decode HEIC files directly. Try Safari on macOS/iOS or Edge with the Windows HEIF Image Extension.',
  'Sign a PDF', 'Choose PDF', 'Choose another PDF', '1 page', '3 pages', 'Signature method', 'Black', 'Navy', 'Page:', 'Stamp note (optional)',
  'Tap page to place', 'Signing…', 'Sign & download PDF', 'Could not read that signature image.', 'Choose a PDF file first.',
  'Draw, type, or upload your signature first.', 'Not a valid PDF file.', 'Could not read the PDF structure.', 'Could not read the PDF trailer.',
  'PDF is missing its root catalog.', 'PDF is missing its pages tree.', 'This PDF has no pages.',
  'This browser cannot decompress compressed PDF streams.', 'Encrypted or password-protected PDFs cannot be signed in the browser.',
  'Could not copy. Select the text and press Ctrl or ⌘ + C.', 'Deleted "42"', 'Duplicated "42"', 'Copied', 'Copied the last answer',
  'Copied as Markdown', 'Copied interface code', 'Preview open', 'Pin chat: 42', 'Unpin chat: 42', 'Rename chat: 42', 'Signed', 'ready', '· 2 account connectors', 'Use The free AI', 'Free allowance today', 'Dismiss notification', 'Loading',
  'Edit photos and PDFs, and more: 29 plugins', 'This chat is not in this browser. A chat opens only in the browser it was made in.',
  'Type a request and chat answers it straight from the service, without the model.',
  'This page ends before 20 December 2026. Keep it, or the link will not work on that day.', 'This page ends before 20 December 2026. Download it, so that you can put it online again.',
  // Photo to PDF, split and reorder (web/src/PdfTools.jsx).
  'Puts your photos into one PDF, a page for each. Nothing is uploaded.',
  'Type the pages you want, or get every page as its own file. Nothing is uploaded.',
  'Move pages up or down, or take them out. Nothing is uploaded.',
  'Choose photos',
  'Add more photos',
  'Look at the PDF',
  'Page size',
  'A4 pages',
  'As the photo',
  'Photos in the PDF',
  'Pages in the PDF',
  'Pages to keep',
  'Working on it…',
  'Download PDF',
  'Download these pages',
  'Every page as a file (ZIP)',
  'This PDF is locked with a password. Unlock it first, then try again.',
  'Page 3', 'Move up: Page 3', 'Move down: Page 3', 'Remove: Page 3', 'Use page numbers from 1 to 12, for example 2-4, 7.',
  ...PLUGINS.filter((p) => !['github', 'linear'].includes(p.id)).map((p) => p.title),
];
const ENGLISH = /\b(the|your|that|this|you|and|again|about|less than|hours?|is missing|cannot|deleted|free|signed|soon|chat:|account connectors)\b/i;

// Runs the page's own script without a page and gives its translate function.
async function translator(code) {
  let source;
  if (code === 'auto-uk') source = i18nScript();
  else {
    const m = await import(`../src/i18n-${code}.js`), name = code.toUpperCase();
    source = langScript(code, m[name], m[`${name}_PATTERNS`], true, m[`${name}_HELPERS`] || {});
  }
  const win = {};
  new Function('window', 'localStorage', 'navigator', 'document', source)(
    win, { getItem: () => (code === 'auto-uk' ? 'uk' : null) }, { languages: [] }, { readyState: 'loading', addEventListener() {} });
  return win.__t;
}

for (const code of ['auto-uk', 'uk', 'ja', 'zh', 'hi', 'de', 'ar', 'fr', 'es', 'nl', 'da', 'tr']) {
  test(`${code}: no English is left on the cards, dialogs and toasts`, async () => {
    const t = await translator(code);
    const replies = [];
    for (const [status, body] of [[200, {}], [410, {}], [500, {}], ...['not_connected', 'needs_reconnect', 'upstream', 'args'].map((error) => [409, { error }])]) {
      replies.push((await approvePending('x', async () => Response.json(body, { status }))).text);
    }
    replies.push((await approvePending('x', async () => { throw new Error('offline'); })).text);
    for (const s of [...SENTENCES, ...replies]) {
      expect(t(s), s).not.toBe(s);
      expect(t(s).replace(/pull request|Windows HEIF Image Extension/gi, ''), s).not.toMatch(ENGLISH);
    }
    // A service's own words after the colon stay as they came.
    expect(t('Not approved: Linear said no')).toEndWith('Linear said no');
  });
}
