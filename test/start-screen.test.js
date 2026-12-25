import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

// The empty start screen is one centred column over the message box, and the header holds the one desktop sign-in.
const app = readFileSync(new URL('../web/src/App.jsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../web/src/app.css', import.meta.url), 'utf8');
const head = app.slice(app.indexOf('function HeaderEnd('), app.indexOf('export default function App('));
const desktop = head.slice(head.indexOf('return (\n    <HStack gap={1}>'));

test('the greeting and the examples are one centred column, only while the chat is empty', () => {
  expect(app).toContain('<ChatMessage sender="assistant" className="start"');
  expect(css).toMatch(/\.earth-content\.empty \.astryx-chat-message\.start\{flex-direction:column;align-items:center;text-align:center/);
  expect(css).toContain('.earth-content.empty .start .chips{justify-content:center}');
});

test('a short screen drops the picture above the greeting', () => {
  expect(css).toMatch(/@media \(max-height:700px\)\{\.earth-content\.empty \.start>div:first-child:not\(:only-child\)\{display:none\}/);
});

test('the header buttons sit at the end of the bar, in either writing direction', () => {
  expect(css).toContain('.chat-head>:last-child{margin-inline-start:auto;align-items:center}');
});

test('on a wide screen the header reads tools, language, then sign-in last', () => {
  const order = ["'Explain'}", "'Look of the page: '", 'label="Settings and usage"', '<LangPill onLeave', '<Badge', 'BOOT.anon && <Tip'];
  const at = order.map((mark) => desktop.indexOf(mark));
  expect(at.every((i) => i >= 0)).toBe(true);
  expect(at).toEqual([...at].sort((a, b) => a - b));
});

test('Explain is an icon button until explain mode is on, and keeps its name', () => {
  expect(desktop).toContain("label={explain ? 'Leave explain mode' : 'Explain'}");
  expect(desktop).toContain('isIconOnly={!explain}');
});

test('a guest badge is hidden, a signed-in name is not', () => {
  expect(desktop).toContain('<span hidden={guest}><Badge label={userLabel()} /></span>');
});

test('the sidebar offers sign-in on phones only, so a wide screen has one sign-in', () => {
  expect(app).toContain('const phone = useNarrow(760);');
  expect(app).toContain('(!BOOT.login || BOOT.anon) && phone && <Button label="Sign in with GitHub"');
});

// The first try styled a <p>, but the line was Markdown, which renders a <div>: the style never applied, and Markdown
// also forced dir="ltr", so Arabic got its full stop at the wrong end.
test('the line under the greeting is plain secondary text, balanced over its lines', () => {
  expect(app).toContain('<Text color="secondary" className="sub">{BOOT.embed ?');
  expect(css).toContain('.earth-content.empty .start .sub{text-wrap:balance}');
  expect(css).not.toMatch(/\.start p\{/);
});
