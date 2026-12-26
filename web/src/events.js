import {spokenText} from './spoken-text.js';
import {splitUi} from '../../src/openui-text.js';

// Turns the NDJSON events of POST /api/run (and of the browser computer) into the state of one chat turn.
// Pure and framework-free, so the tests can run it without a browser. Every event type the current page understands is here.
import { siteProgress } from '../../src/site-progress.js';

// While a task runs there is no Send button, but the composer still empties itself on Enter (#650). True means: hold the key,
// so the draft stays. Touch keyboards add a line on Enter, and an IME uses it to finish a word.
export const holdEnter = (e, {busy, value}) => !!(busy && e.key === 'Enter' && !e.shiftKey && !e.isComposing && !e.nativeEvent?.isComposing && e.keyCode !== 229 && String(value || '').trim());

export const newTurn = (task) => ({
  task, steps: [], text: '', answer: null, status: 'Working', link: '', linkError: '', video: '', outs: [], sources: [], widgets: [], workers: [],
  error: null, needPod: false, browser: null, model: '', podStarted: 0, kept: null,
  // #670: the highest step the server has reached, its step budget, and when the turn started, for the live status line.
  step: 0, of: 0, startedAt: Date.now(),
});

const step = (t, s) => ({ ...t, steps: [...t.steps, { status: 'complete', ...s }] });
// Only web addresses become links: a javascript: or data: value from the stream is dropped.
const webUrl = (u) => (/^https?:\/\//i.test(String(u || '')) ? String(u) : '');
const chars = (n) => Number(n || 0).toLocaleString();

export function applyEv(t, ev) {
  switch (ev.type) {
    // A retry repeats a step and a backup model can start counting again: the shown step only goes up (#670).
    case 'thinking': return { ...t, status: 'Thinking…', step: Math.max(t.step || 0, Number(ev.step) || 0), of: Number(ev.of) || t.of || 0, text: '' };
    // What the server is doing right now, in words for the person. It adds no row (docs/adr/0019).
    case 'status': return { ...t, status: String(ev.text || '') || t.status };
    case 'sources': return { ...t, status: 'Read ' + ev.sources.length + (ev.sources.length > 1 ? ' sources' : ' source') + ' on Wikipedia' };
    case 'pod_starting': return { ...step(t, { name: 'computer', target: 'Starting a computer' }), status: 'Starting a computer', podStarted: Date.now() };
    case 'pod_started': return { ...t, podStarted: 0, status: 'Computer ready on ' + ev.provider, node: ev.provider };
    case 'run': return { ...step(t, { name: 'run', target: ev.command, node: t.node }), status: 'Running a command' };
    case 'write': return { ...step(t, { name: 'write', target: ev.path + ' (' + chars(ev.bytes) + ' characters)', node: t.node }), status: 'Writing files' };
    case 'read': return step(t, { name: 'read', target: ev.path, node: t.node });
    case 'publish': return { ...step(t, { name: 'publish', target: ev.path }), status: 'Publishing' };
    case 'worker': return { ...step(t, { name: 'worker', target: 'Running ' + ev.path + ' as a Worker in this tab' }), workers: [...t.workers, ev] };
    case 'site': {
      const label = siteProgress(ev.layout);
      const translate = globalThis.window?.__t;
      return { ...step(t, { name: 'site', target: (translate ? translate(label) : label) + ': ' + ev.title }), status: 'Publishing' };
    }
    case 'image_start': return { ...step(t, { name: 'image', target: 'Drawing the picture' }), status: 'Drawing the picture' };
    case 'photo': return { ...step(t, { name: 'image', target: 'Drawing the photo for the page' }), status: 'Drawing the photo' };
    case 'share': return { ...step(t, { name: 'share', target: 'Giving the running app a public link (port ' + Number(ev.port) + ')' }), status: 'Sharing the app' };
    case 'system_plan': return { ...step(t, { name: 'system', target: 'Building a system of ' + ev.services.length + ' services: ' + ev.services.join(', ') }), status: 'Building a system' };
    case 'system_start': return step(t, { name: 'system', target: 'Starting all services with Flisk' });
    case 'video_start': return { ...step(t, { name: 'video', target: 'Making a video: ' + ev.title + ' (' + ev.scenes + ' scenes)' }), status: 'Making a video' };
    case 'note': {
      const last = t.steps[t.steps.length - 1];
      return last && last.name === 'note' && last.target === ev.text ? t : step(t, { name: 'note', target: ev.text });
    }
    case 'output': {
      const exitCode = ev.exitCode == null ? null : Number(ev.exitCode);
      if (ev.error) return { ...t, outs: [...t.outs, { text: ev.error, bad: true, exitCode }] };
      const text = [ev.stdout, ev.stderr, ev.content].filter(Boolean).join('\n').replace(/\n$/, '');
      const bad = Boolean(exitCode);
      const line = text.trim() ? text : bad ? 'Exit code ' + exitCode + ' (no output)' : '';
      return {
        ...t,
        link: webUrl(ev.live || ev.published) || t.link,
        // The newest link decides: a later good publish clears the mark of a broken one (#671).
        linkError: webUrl(ev.live || ev.published) ? ev.scriptError || '' : t.linkError,
        video: ev.video || t.video,
        outs: line ? [...t.outs, { text: line, bad, exitCode }] : t.outs,
      };
    }
    case 'search': return { ...step(t, { name: 'search', target: 'Searching the web: ' + ev.query }), status: 'Searching the web' };
    case 'websources': return { ...t, sources: [...t.sources, ...(ev.results || []).filter((r) => webUrl(r?.url))] };
    case 'pod_stopped': return step(t, { name: 'computer', target: ev.ok === false ? 'Could not stop the computer. Check it at your provider.' : 'Computer stopped' });
    case 'pod_kept': {
      const until = ev.until ? new Date(ev.until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'the provider stops it';
      const target = ev.days
        ? 'Computer kept running for the live app: it sleeps when idle, wakes on a visit, deleted after ' + Number(ev.days) + ' days'
        : 'Computer kept running for the live app until ' + until;
      return { ...step(t, { name: 'computer', target }), kept: { days: Number(ev.days) || 0, until: ev.until || 0 } };
    }
    case 'widget': return { ...t, widgets: [...t.widgets, ev] };
    case 'delta': return { ...t, text: t.text + ev.text };
    case 'retry': return { ...t, text: '' };
    case 'reroute': return { ...step(t, { name: 'model', target: ev.text }), status: ev.text };
    case 'model': return { ...step(t, { name: 'model', target: 'Answered by ' + ev.name }), model: ev.name };
    // `cut`: the steps ran out with nothing to open (docs/adr/0023).
    case 'answer': return { ...t, answer: ev.text, ...(ev.cut ? { cut: true } : {}) };
    case 'shopask': return ev.spec && typeof ev.spec === 'object' ? { ...t, shopAsk: ev.spec } : t;
    // A change to code that waits for the person (docs/adr/0028), and what has to be connected first.
    case 'pending': return ev.pending && typeof ev.pending === 'object' ? { ...t, pending: ev.pending } : t;
    case 'connect': return ev.url === '/connect/github' || /^https:\/\/github\.com\//.test(String(ev.url || '')) ? { ...t, connect: ev.url } : t;
    case 'needcomputer': return { ...t, needPod: true };
    case 'browseranswer': return { ...t, browser: ev };
    case 'error': return { ...t, error: { message: ev.error, kind: ev.kind || 'other' } };
    case 'file': return ev.error ? { ...t, outs: [...t.outs, { text: 'Could not put ' + ev.path + ' on the computer: ' + ev.error, bad: true }] } : t;
    case 'github': return !ev.ok ? { ...t, outs: [...t.outs, { text: 'GitHub sign-in on the computer failed: ' + ev.error, bad: true }] } : t;
    default: return t;
  }
}

// What the card under a failed task offers, by the kind the server gave. Same choices as the current page.
export function nextSteps(kind, onFree) {
  const k = onFree && (kind === 'key' || kind === 'model' || kind === 'limit') ? 'other' : kind;
  if (k === 'key') return ['setup-key', 'wolf'];
  if (k === 'model') return ['choose-model', 'wolf'];
  if (k === 'limit') return ['wolf', 'change-provider'];
  if (k === 'computer') return ['connect-computer', 'retry'];
  if (k === 'busy') return ['retry', 'openrouter', 'discord'];
  return ['retry', 'change-model'];
}

// The text of a past chat's first line, used as its title in the side list.
export const chatTitle = (msgs) => String((msgs[0] && msgs[0].content) || '').split('\n')[0].slice(0, 80);

// The part of a task's streamed text and answer the user reads: the final answer wins over the live text.
// While a computer starts (#347, as on /classic): a start usually takes about POD_EXP seconds. The bar runs to 90% in that time,
// then creeps toward 98% so it never looks done before pod_started says so.
export const POD_EXP = 40;
export function podProgress(startedAt, now = Date.now()) {
  const s = Math.max(0, (now - startedAt) / 1000);
  const pct = Math.round(s < POD_EXP ? (s / POD_EXP) * 90 : 90 + (1 - Math.exp(-(s - POD_EXP) / 30)) * 8);
  const left = Math.max(0, Math.ceil(POD_EXP - s));
  return {pct, text: pct + '%' + (left > 0 ? ' · about ' + left + 's left' : ' · taking longer than usual, still starting')};
}

// "part 2 of 6": the headings that are written, out of the numbered list the solution starts with (its own lines, not the points under one).
export function partOf(text) {
  const at = text.search(/^## /m);
  if (at < 0) return '';
  const done = (text.match(/^## /gm) || []).length, all = text.slice(0, at).split('\n').filter((l) => /^\d{1,3}[.)] /.test(l)).length;
  return 'part ' + done + (all >= done ? ' of ' + all : '');
}

// The line under a running turn (#670): what it is doing, the step out of the budget, and the seconds so far once the
// wait is long enough to notice: ["Thinking…", "step 2 of 8", "23 s"]. Each part is its own text node, so the page
// translator matches each one ("Thinking…" from the dictionary, "step 2 of 8" from a pattern).
export function liveStatus(t, now = Date.now()) {
  const secs = t.startedAt ? Math.floor((now - t.startedAt) / 1000) : 0;
  // Homework is written part by part (docs/adr/0019): the words that came say which part it is at.
  if (t.homework && t.text) return ['Writing the solution', partOf(t.text), secs >= 5 ? secs + ' s' : ''].filter(Boolean);
  return [t.status || 'Working', t.step ? 'step ' + t.step + (t.of ? ' of ' + t.of : '') : '', secs >= 5 ? secs + ' s' : ''].filter(Boolean);
}

// The tool rows of a turn (#670): every model row (who answered, a switch to a backup model) becomes one line, placed
// where the first one was, so 3 writes and a publish stay 4 action rows however often the model changed.
export function toolRows(steps) {
  const models = steps.filter((s) => s.name === 'model');
  if (models.length < 2) return steps;
  const answered = models.filter((s) => /^Answered by /.test(s.target || ''));
  const names = answered.map((s) => s.target.slice('Answered by '.length));
  const switches = names.filter((n, i) => i > 0 && n !== names[i - 1]).length + (models.length - answered.length);
  const last = answered.length ? answered[answered.length - 1].target : models[models.length - 1].target;
  const one = { ...models[0], target: last + (switches ? ' · switched model ' + switches + (switches === 1 ? ' time' : ' times') : '') };
  const first = steps.indexOf(models[0]);
  return steps.filter((s, i) => s.name !== 'model' || i === first).map((s) => (s === models[0] ? one : s));
}

export const shownText = (t) => (t.answer !== null ? t.answer : t.text);

function announceAnswer(answer) {
  const prefix = 'Answer ready: ';
  const limit = 200 - prefix.length;
  const endsSentence = /[.!?…。！？]$/;
  const text = spokenText(answer.replace(/^[ \t]*(?:[-*+] |\d+[.)] )[ \t]*/gm, ''));
  if (!text) return 'Answer ready.';
  const punctuated = endsSentence.test(text) ? text : text + '.';
  if (punctuated.length <= limit) return prefix + punctuated;

  let preview = '';
  for (const {segment, index} of new Intl.Segmenter(undefined, {granularity: 'sentence'}).segment(text)) {
    const end = index + segment.trimEnd().length;
    if (end > limit) break;
    if (endsSentence.test(segment.trimEnd())) preview = text.slice(0, end);
  }
  return preview ? prefix + preview : 'Answer ready.';
}

// The words a screen reader hears in the polite live region (#353): the running status, then the end of the last turn.
export function liveText(turns, busy) {
  const x = turns[turns.length - 1];
  if (!x || x.old) return '';  // a chat opened from the list is not news
  if (busy) return (x.t.status || 'Working') + '…';
  if (x.t.error) return '';  // the error card is a role="alert" of its own
  const a = shownText(x.t);
  return a ? announceAnswer(a) : (x.t.status === 'Done' ? 'Done.' : '');
}

// Pictures in an answer, as Markdown images (![alt](src)): each gets a Save picture button (#354).
// Only the prose is read: an address inside an interface program is not a picture of the answer.
export const pictures = (text) => [...new Set([...splitUi(text || '').filter((p) => p.type === 'md').map((p) => p.text).join('\n').matchAll(/!\[[^\]]*\]\(((?:https?:\/\/|\/)[^\s)]+)\)/g)].map((m) => m[1]))];

// A ?voice= link opens voice talk: 1, true or talk; anything else is ignored (#364).
export const wantsVoice = (search) => /^(1|true|talk)$/.test(new URLSearchParams(search || '').get('voice') || '');

// A link can open the chat with its question already in the box: /?mode=search&q=... (the Advanced search icon on
// search.flisk.si and maps.flisk.si). The question is only put in the box, never sent: the visitor presses Enter.
// `mode` means nothing here any more (the router decides), so it is dropped with `q`; other parameters stay.
// `submit=1` asks for the question to be sent at once; the server only honours it for a trusted visit (src/link-submit.js)
// and tells the page with BOOT.autoSubmit, so here it is only reported and dropped from the address.
// Control characters become spaces and the question is capped at 2000.
export const linkQuestion = (search) => {
  const sp = new URLSearchParams(search || '');
  const found = sp.has('q') || sp.has('mode') || sp.has('submit');
  const q = (sp.get('q') || '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').slice(0, 2000);
  const submit = sp.get('submit') === '1';
  sp.delete('q');
  sp.delete('mode');
  sp.delete('submit');
  return { q, rest: sp.toString(), found, submit };
};

// Formats limit reset time (in milliseconds) into words for LimitCard (#360).
export function resetText(ms) {
  const n = Number(ms) || 0;
  if (n <= 0) return '';
  if (n < 45000) return 'less than a minute';
  const h = Math.floor(n / 3600000);
  const m = Math.round((n % 3600000) / 60000);
  if (h && m) {
    if (m === 60) return `about ${h + 1} hours`;
    return `about ${h} hour${h > 1 ? 's' : ''} ${m} minute${m > 1 ? 's' : ''}`;
  }
  if (h) return `about ${h} hour${h > 1 ? 's' : ''}`;
  if (m) {
    if (m === 60) return 'about 1 hour';
    return `about ${m} minute${m > 1 ? 's' : ''}`;
  }
  return 'less than a minute';
}
