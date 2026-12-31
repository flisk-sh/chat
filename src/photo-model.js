// The free models that can see (docs/adr/0007), for a homework question. The order is the one the free AI has for words: OpenRouter's
// free models, then Workers AI on our own account with a small daily share.
import { DeadlineError, withDeadline } from './deadline.js';
import { overDailyLimit } from './limits.js';
import { readAiStream } from './say-stream.js';
import { FREE_BUSY, OPENROUTER_URL, SUBREQUESTS_RE, SUBREQUESTS_USED, oneModel, shortModel } from './model.js';

// Checked on 2026-12-24 against openrouter.ai/api/v1/models: free, and image is one of the inputs. Particle-1 is first: it had 51 of 51
// results right on eight pages of the task set that day, while the others were busy. Three companies run them, so a queue at one does
// not stop the others. Not here: nemotron-3-nano-omni, which was asked for six questions that day and answered none.
export const PHOTO_MODELS = ['particle-ai/particle-1:free', 'google/gemma-4-31b-it:free', 'google/gemma-4-26b-a4b-it:free', 'nvidia/nemotron-3.5-super-vl:free'];
// Particle-1 thinks before it writes, and nobody sees a word meanwhile: 67 to 141 s for a real lab. Asked not to think, it wrote after
// 0.4 s, and as well (docs/adr/0020). If it thinks anyway, that counts as tokens, so it gets more of them.
const EXTRA = { 'particle-ai/particle-1:free': { maxTokens: 24_000, reasoning: { effort: 'none' } } };
// A queue at a free model is short: the models that said "later" are asked again after the first wait, then Workers AI, then three
// times more. 20 s in all was too little: on 2026-12-24 a question that got "busy" was often answered a minute later.
export const PHOTO_WAITS = [5000, 15000, 30_000, 30_000];
// "Later", and not "no more today": the account's daily share of free answers does not come back in seconds.
const usedUp = (r) => /per.?day|daily|for today/i.test(r.error);
// A time-out is not asked again, whoever noticed it: we (timedOut) or the provider (HTTP 408 or 504). It took long already.
const tooSlow = (r) => r.timedOut || /\(HTTP (?:408|504)\)/.test(r.error);
const askAgain = (r) => !tooSlow(r) && !usedUp(r) && (r.kind === 'limit' || r.kind === 'provider');
// "Try again in a minute" is wrong when no model has anything left before tomorrow.
export const PHOTO_USED_UP = 'The free AI has read all the photos it can for today. Come back tomorrow, or keep going free with your own OpenRouter account.';
export const PHOTO_WORKERS_AI = '@cf/google/gemma-4-26b-a4b-it';
export const PHOTO_TOKENS = 8000; // several pages with every step written out
// The account's free Workers AI allowance is shared by all of Flisk, and one long answer costs far more than a chat reply.
export const PHOTO_WORKERS_PER_DAY = 15;
export const PHOTO_WORKERS_PER_PERSON = 3;
// Ten pages took it up to two minutes on 2026-12-24, so two minutes was too little.
export const PHOTO_WORKERS_MS = 240_000;

// The models are asked through inference (ADR 0037). The direct calls stay as the backup, for when inference itself cannot
// answer: a model's own "busy" or "used up" passes through and is not asked twice.
const HOMEWORK_URL = 'https://inference.flisk.si/homework';
export function homeworkFetch(env, direct) {
  if (!env.HOMEWORK_AI) return direct;
  return async (url, init) => {
    try {
      const res = await env.HOMEWORK_AI.fetch(HOMEWORK_URL, init);
      if (!res.headers.has('x-inference-error')) return res;
      console.warn('homework through inference:', res.status);
    } catch (e) {
      if (init?.signal?.aborted) throw e;
      console.warn('homework through inference:', String(e?.message || e).slice(0, 200));
    }
    return direct(url, init);
  };
}
async function workersRun(env, input) {
  if (env.HOMEWORK_AI) {
    try {
      const res = await env.HOMEWORK_AI.fetch(HOMEWORK_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: PHOTO_WORKERS_AI, ...input }) });
      if (res.ok) return input.stream && /event-stream/.test(res.headers.get('content-type') || '') ? res.body : await res.json();
      console.warn('homework through inference:', res.status);
      if (!env.AI) throw new Error(`inference answered ${res.status}`);
    } catch (e) {
      if (!env.AI) throw e;
      console.warn('homework through inference:', String(e?.message || e).slice(0, 200));
    }
  }
  return env.AI.run(PHOTO_WORKERS_AI, input);
}

export function photoModel(env, fetchImpl = fetch, { id = '', trace = () => {}, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const viaOpenRouter = (model) => oneModel(env, homeworkFetch(env, fetchImpl), { ai: 'openrouter', url: OPENROUTER_URL, model, key: env.OPENROUTER_KEY, referer: true, relay: false, maxTokens: PHOTO_TOKENS, ...EXTRA[model] });
  const workersFull = async () => (await overDailyLimit(id || 'nobody', { cache: env.LIMIT_CACHE, db: env.DB, limit: PHOTO_WORKERS_PER_PERSON, scope: 'photo-ai-person' }))
    || overDailyLimit('everyone', { cache: env.LIMIT_CACHE, db: env.DB, limit: PHOTO_WORKERS_PER_DAY, scope: 'photo-ai' });
  const viaWorkers = async (messages, onDelta) => {
    if (!env.AI && !env.HOMEWORK_AI) return { error: 'no Workers AI binding', kind: 'provider' };
    if (await workersFull()) return { error: 'the photo share of Workers AI is used up for today', kind: 'limit' };
    // Words go out as they are written: this model takes about a minute a page, and a minute of nothing reads as broken.
    if (typeof onDelta === 'function') {
      try {
        const s = await withDeadline(workersRun(env, { messages, max_tokens: PHOTO_TOKENS, stream: true }), PHOTO_WORKERS_MS, 'Workers AI');
        if (s && typeof s.getReader === 'function') {
          const text = String(await withDeadline(readAiStream(s, onDelta), PHOTO_WORKERS_MS, 'Workers AI', () => { s.cancel?.().catch(() => {}); }) || '').trim();
          return text ? { text } : { error: 'the model sent an empty answer', kind: 'empty' };
        }
      } catch (e) {
        // A time-out is final. Anything else (a model that cannot stream) is asked once more for the whole answer.
        if (e instanceof DeadlineError) return { error: String(e.message).slice(0, 200), kind: 'provider' };
      }
    }
    try {
      const r = await withDeadline(workersRun(env, { messages, max_tokens: PHOTO_TOKENS }), PHOTO_WORKERS_MS, 'Workers AI');
      const c = r?.choices?.[0];
      const text = String(r?.response ?? c?.message?.content ?? '').trim();
      return text ? { text, ...(c?.finish_reason === 'length' ? { cut: true } : {}) } : { error: 'the model sent an empty answer', kind: 'empty' };
    } catch (e) {
      return { error: String(e?.message || e).slice(0, 200), kind: 'provider' };
    }
  };
  // only: the model that wrote the first part of a long answer writes the rest of it.
  // onStage: 'again' when a wait is over, 'work' when a model has started (docs/adr/0019).
  return async (messages, { onDelta, onReroute, onStage, only = '' } = {}) => {
    const tried = new Map(); // the last thing each model said
    let failed = '', refusedKey = false;
    const ask = async (model) => {
      if (failed) onReroute?.(`${failed} is busy, switching to ${shortModel(model)}`);
      const r = model === PHOTO_WORKERS_AI ? await viaWorkers(messages, onDelta) : await viaOpenRouter(model)(messages, { onDelta, onAlive: () => onStage?.('work') });
      if (!r.error) return { ...r, by: model };
      if (SUBREQUESTS_RE.test(r.error)) return { error: SUBREQUESTS_USED, kind: 'subrequests' };
      // Our own key stopped working: nobody can fix that by trying again, so it must not look like a queue (it did until 2026-12-24).
      if (r.kind === 'key' && !refusedKey) { refusedKey = true; trace({ kind: 'error', why: "chat's OpenRouter key was refused", expected: 'openrouter', actual: 'none', detail: r.error.slice(0, 300) }); }
      tried.set(model, r);
      failed = shortModel(model);
      return null;
    };
    const wanted = (m) => !only || m === only;
    let queue = (env.OPENROUTER_KEY ? PHOTO_MODELS : []).filter(wanted);
    for (let round = 0; round <= PHOTO_WAITS.length; round++) {
      if (round) {
        queue = queue.filter((m) => askAgain(tried.get(m)));
        if (!queue.length && round > 1) break;
        if (queue.length) {
          onReroute?.(`Every free model is busy, trying again in ${Math.round(PHOTO_WAITS[round - 1] / 1000)} s`);
          await wait(PHOTO_WAITS[round - 1]);
          onStage?.('again');
          failed = '';
        }
      }
      // Workers AI has a small daily share, so it comes after the free models had their second chance.
      for (const model of [...queue, ...(round === 1 && wanted(PHOTO_WORKERS_AI) ? [PHOTO_WORKERS_AI] : [])]) {
        const r = await ask(model);
        if (r) return r;
      }
    }
    const said = [...tried].map(([m, r]) => `${shortModel(m)}: ${r.error}`).join('; ');
    trace({ kind: 'error', why: 'no free model read the photos', expected: 'photo', actual: 'none', detail: said.slice(0, 300) });
    // detail: why each model said no. The task set reads it; a person only sees "busy".
    return { error: [...tried.values()].every(usedUp) ? PHOTO_USED_UP : FREE_BUSY, kind: 'busy', detail: said.slice(0, 1200) };
  };
}
