// Time limits for calls that may never answer (docs/adr/0009). A model that took the request and went quiet used to hold a task for ever.
export class DeadlineError extends Error {}

// Settles like `promise`, or rejects after `ms`. onLate stops the work that is still running.
export function withDeadline(promise, ms, what = 'the call', onLate = () => {}) {
  let timer;
  const late = new Promise((_, no) => {
    timer = setTimeout(() => {
      const e = new DeadlineError(`${what} did not answer in ${Math.round(ms / 1000)} s`);
      try { onLate(e); } catch { /* it is given up either way */ }
      no(e);
    }, ms);
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

// first: until the first word of a streamed answer. idle: the longest pause between two pieces. whole: an answer that is not streamed.
export const FREE_LIMITS = { first: 75_000, idle: 45_000, whole: 120_000 };
export const BACKUP_LIMITS = { first: 45_000, idle: 30_000, whole: 90_000 };
export const OWN_KEY_LIMITS = { first: 240_000, idle: 120_000, whole: 300_000 };
export const HELPER_MS = 4_000; // a small question that only helps to choose what to do
export const WORKERS_AI_MS = 60_000;

// Sends `beat` every `ms` until the returned function is called, so the page can tell slow from dead.
export const PING_MS = 10_000;
export function heartbeat(beat, ms = PING_MS) {
  const t = setInterval(beat, ms);
  return () => clearInterval(t);
}
