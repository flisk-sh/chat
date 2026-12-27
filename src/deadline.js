// Time limits for calls that may never answer (docs/adr/0009). A model that took the request and went quiet used to hold a task for ever.
export class DeadlineError extends Error {}

// Settles like `promise`, or rejects after `ms`. onLate stops the work that is still running.
export function withDeadline(promise, ms, what = 'the call', onLate = () => {}) {
  let timer;
  const late = new Promise((_, no) => {
    timer = setTimeout(() => {
      const e = new DeadlineError(`${what} did not answer in ${Math.round(ms / 1000)} s`);
      no(e); // first: cancelling a stream ends its read, which would look like a finished answer
      try { onLate(e); } catch { /* it is given up either way */ }
    }, ms);
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

// The same for a stream: one timer for all of it. A new timer for each piece costs more than reading the piece, and Cloudflare stops a
// request that works too long. until() says when to give up, and may move while the stream runs.
export function streamDeadline(until, what = 'the call', onLate = () => {}) {
  let timer, give;
  const from = Date.now();
  const late = new Promise((_, no) => { give = no; });
  late.catch(() => {}); // nobody may be waiting for a piece at that moment
  const look = () => {
    const left = until() - Date.now();
    if (left > 0) { timer = setTimeout(look, left); return; }
    const e = new DeadlineError(`${what} went quiet, ${Math.round((Date.now() - from) / 1000)} s after it was asked`);
    give(e); // first, as above
    try { onLate(e); } catch { /* it is given up either way */ }
  };
  timer = setTimeout(look, Math.max(1, until() - from));
  return { late, stop: () => clearTimeout(timer) };
}

// first: until the first sign of life of a streamed answer. idle: the longest pause between two pieces. whole: an answer that is not streamed.
// word: until the first word of the answer, however busily the model thinks. Any piece of
// thinking counts as a sign of life, so without this limit a model that only thinks is never given up.
export const FREE_LIMITS = { first: 60_000, word: 75_000, idle: 45_000, whole: 120_000 };
export const BACKUP_LIMITS = { first: 45_000, idle: 30_000, whole: 90_000 };
// A text backup has a first-word limit too: on 2026-12-26 one only thought for over 200 s, and nobody was asked after it. Not for homework from photos, which uses the same limits and needs the thinking.
export const BACKUP_WORD_MS = 25_000;
// All backups of one answer share this much time (docs/adr/0031). Each used to have its own limit, and a person waited for the sum: over four minutes.
// words: the answer is shown while it is written, so only the wait for its first word counts. whole: an answer that comes in one piece.
export const BACKUPS_MS = { words: 70_000, whole: 110_000 };
export const BACKUP_ASK_MS = { words: BACKUP_WORD_MS, whole: 50_000 }; // one request of them
export const TOO_SHORT_MS = 3_000; // with less time left the next one is not asked
export const OWN_KEY_LIMITS = { first: 240_000, idle: 120_000, whole: 300_000 };
export const HELPER_MS = 4_000; // a small question that only helps to choose what to do
export const WORKERS_AI_MS = 60_000;

// Sends `beat` every `ms` until the returned function is called, so the page can tell slow from dead.
export const PING_MS = 10_000;
export function heartbeat(beat, ms = PING_MS) {
  const t = setInterval(beat, ms);
  return () => clearInterval(t);
}
