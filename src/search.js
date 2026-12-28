// Search mode: the model asks for a web search, the Worker runs it, the model answers from the numbered sources.
// No computer is started for a search. The search itself is search.flisk.si's (docs/adr/0033): chat keeps no list of sources, no ranking and
// no cache of its own. A signed-in visitor searches through connectors.flisk.si when the gateway is on (web-search-gateway.js).

import { mcpCall, stripTracking } from './connectors.js';

export const MODES = ['chat', 'build', 'create', 'search', 'computer', 'fast'];
export const cleanMode = (m) => (MODES.includes(String(m)) ? String(m) : 'chat');

export const MAX_RESULTS = 6;
export const MAX_QUERY = 200;

export const cleanQuery = (q) => String(q ?? '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_QUERY);

export const SEARCH_URL = 'https://search.flisk.si';
// Other people wrote these texts: no angle bracket of theirs reaches the page.
const plain = (s, n) => String(s ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
/** Asks Search for pages from all its sources, the general web index included (docs/adr/0033). */
export const askSearch = (q, { fetch = globalThis.fetch, base = SEARCH_URL } = {}) => mcpCall(fetch, base || SEARCH_URL, 'search_web', { q });

// The ethics gate (flisk-sh/connectors ADR 0174): Search leaves out what is blocked and marks the pages of places that Flisk trusts. An
// answer is written from those alone when there are any, with a product that the question names (Ranker), and otherwise from all.
export const bestSources = (results) => (results.some((r) => r.trusted) ? results.filter((r) => r.trusted || r.source === 'ranker') : results);

// Returns { results: [{ title, url, snippet, source }] } or { error }. The log says how it went, never what was asked.
export async function searchWeb(query, { fetch, base, log = (e) => console.log(JSON.stringify(e)) } = {}) {
  const q = cleanQuery(query);
  if (!q) return { error: 'the search needs words to look for' };
  const t0 = Date.now();
  const r = await askSearch(q, { fetch, base });
  const seen = new Set();
  // `matchesOnly` marks a page that is about one word of the question, not the question: the model would cite it as an answer.
  const results = bestSources((r.data?.results || []).filter((x) => x && !x.matchesOnly))
    .map((x) => ({ title: plain(x?.title, 120), url: stripTracking(x?.url), snippet: plain(x?.snippet, 600), source: plain(x?.source, 40) }))
    .filter((x) => x.title && x.url && !seen.has(x.url) && seen.add(x.url))
    .slice(0, MAX_RESULTS);
  const isDown = Boolean(r.error || r.notice || (!results.length && r.data?.degraded));
  try { log({ event: 'search', results: results.length, ms: Date.now() - t0, ...(isDown ? { failed: true } : {}) }); } catch {}
  if (results.length) return { results };
  return { error: isDown ? 'web search is not answering right now' : `no web results for "${q}"` };
}

// The results that are about what was asked. With no AI to read them nobody else looks: a page about a jazz bar in Tokyo, "deep navy, thin
// gold lines", was answered with a paper on deep neural networks (2026-12-27). A result must share two words with a longer question. Short
// questions, and languages written without spaces, are left as they are.
const stems = (text) => new Set((String(text ?? '').toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) || []).map((w) => w.slice(0, 5)));
export function resultsAbout(results, query) {
  const asked = stems(query);
  if (asked.size < 4 || /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(query)) return results;
  return results.filter((r) => {
    const has = stems(`${r.title} ${r.snippet}`);
    return [...asked].filter((w) => has.has(w)).length >= 2;
  });
}

// No AI is available (every free model is busy or out of budget): the answer is what the web says, straight from the best
// results, with the sources. Better than an error when the search already found the page.
export function answerFromWeb(results, usedUp = false) {
  const top = results.slice(0, 3).filter((r) => r.snippet);
  const body = top.map((r, i) => `**${r.title}** [${i + 1}]\n${r.snippet}`).join('\n\n');
  const sources = results.map((r, i) => `- [${i + 1}] [${r.title}](${r.url})`).join('\n');
  return `${body || 'These are the best matches I found.'}\n\n**Sources**\n${sources}\n\n_The free AI is ${usedUp ? 'nearly used up for today' : 'busy right now'}, so this comes straight from the web without it writing an answer. ${usedUp ? 'Try again later or tomorrow' : 'Try again in a minute'} for a written one._`;
}

// What the model reads back: numbered, so the answer can cite [1], [2].
export const formatResults = (results) => results.map((r, i) => `[${i + 1}] ${r.title}\n${r.url}\n${r.snippet}`).join('\n\n');

// Extra instructions per mode. chat/build/create keep the normal prompt.
export const modeNote = (mode, maxSteps) => {
  if (mode === 'search') {
    return `\n\nSEARCH MODE is on. You can search the web with one more action shape: {"search": "<short query>"}. Search first for anything about facts, news, prices, people, products or "latest". Search again with different words if the first results do not answer it (at most 2 searches). Then "say" the answer in your own words and cite the sources as [1], [2] matching the numbered results. Do not start a computer unless the user asks you to build or run something.`;
  }
  if (mode === 'computer') {
    return `\n\nCOMPUTER MODE is on. The user wants real work done on the computer. Your FIRST action must be "run" or "write" on the computer, not "say". Check results by running them, do the work in up to ${Math.max(1, maxSteps - 1)} actions, and "say" what you did and the result.`;
  }
  return '';
};
