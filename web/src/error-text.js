// What a person reads when something fails: a sentence that says what to do, never the browser's own words ("Failed to fetch") or a
// bare status. The detail goes to the console. Every sentence here is in the dictionaries (src/i18n-*.js).
export const OFFLINE = 'Could not reach Chat. Check your connection and try again.';
export const FAULT = 'That did not work. Try again in a minute.';

// fetch() whose network failure reads as `offline`. Stopping a request stays an AbortError.
export const reach = (url, init, { offline = OFFLINE, fetchImpl = fetch } = {}) => fetchImpl(url, init).catch((e) => {
  if (e?.name === 'AbortError') throw e;
  console.error(url, e);
  throw new Error(offline);
});

// Our own messages are thrown as a plain Error; the browser's are a TypeError, DOMException and so on, and give `fault` instead.
export function errorText(e, fault = FAULT) {
  if (e?.name === 'Error' && e.message) return String(e.message).slice(0, 300);
  console.error(e);
  return fault;
}

// The sentence for a refused answer: the server's own when it sent one, else `fault`.
export function refusalText(res, body, fault = FAULT) {
  if (typeof body?.error === 'string' && body.error) return body.error;
  console.error(res.url, res.status);
  return fault;
}
