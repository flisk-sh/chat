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
// Particle-1 thinks before it writes, and that took two to three minutes for two pages. It is asked to think less, and its thinking
// counts as tokens, so it gets more of them.
export const OUTLINE_MS = 15_000; // the list of parts is only worth having while it is quick (docs/adr/0020)
const EXTRA = { 'particle-ai/particle-1:free': { maxTokens: 24_000, reasoning: { effort: 'low' } } };
// A queue at a free model is short: the models that said "later" are asked again after the first wait, then Workers AI, then three
// times more. 20 s in all was too little: on 2026-12-24 a question that got "busy" was often answered a minute later.
export const PHOTO_WAITS = [5000, 15000, 30_000, 30_000];
// "Later", and not "no more today": the account's daily share of free answers does not come back in seconds.
const askAgain = (r) => !r.timedOut && !/per.?day|daily/i.test(r.error) && (r.kind === 'limit' || r.kind === 'provider');
export const PHOTO_WORKERS_AI = '@cf/google/gemma-4-26b-a4b-it';
export const PHOTO_TOKENS = 8000; // several pages with every step written out
// The account's free Workers AI allowance is shared by all of Flisk, and one long answer costs far more than a chat reply.
export const PHOTO_WORKERS_PER_DAY = 15;
export const PHOTO_WORKERS_PER_PERSON = 3;
// Ten pages took it up to two minutes on 2026-12-24, so two minutes was too little.
export const PHOTO_WORKERS_MS = 240_000;

export function photoModel(env, fetchImpl = fetch, { id = '', trace = () => {}, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const viaOpenRouter = (model, think = '') => oneModel(env, fetchImpl, { ai: 'openrouter', url: OPENROUTER_URL, model, key: env.OPENROUTER_KEY, referer: true, maxTokens: PHOTO_TOKENS, ...EXTRA[model], ...(think && EXTRA[model] ? { reasoning: { effort: think } } : {}) });
  // A short question about the pages, asked before the real one: each model once, no waits, no daily share of Workers AI. '' when nobody
  // answered in time: the solution does not depend on it.
  const quick = async (messages) => {
    const until = Date.now() + OUTLINE_MS;
    for (const model of env.OPENROUTER_KEY ? PHOTO_MODELS : []) {
      const left = until - Date.now();
      if (left < 1000) break;
      const ask = oneModel(env, fetchImpl, { ai: 'openrouter', url: OPENROUTER_URL, model, key: env.OPENROUTER_KEY, referer: true, maxTokens: 1000, ms: left, ...(EXTRA[model] ? { reasoning: { effort: 'none' } } : {}) });
      const r = await ask(messages);
      if (!r.error && !r.cut) return r.text; // half a list would leave the rest of the homework out
      if (r.error && SUBREQUESTS_RE.test(r.error)) break;
    }
    return '';
  };
  const workersFull = async () => (await overDailyLimit(id || 'nobody', { cache: env.LIMIT_CACHE, limit: PHOTO_WORKERS_PER_PERSON, scope: 'photo-ai-person' }))
    || overDailyLimit('everyone', { cache: env.LIMIT_CACHE, limit: PHOTO_WORKERS_PER_DAY, scope: 'photo-ai' });
  const viaWorkers = async (messages, onDelta) => {
    if (!env.AI) return { error: 'no Workers AI binding', kind: 'provider' };
    if (await workersFull()) return { error: 'the photo share of Workers AI is used up for today', kind: 'limit' };
    // Words go out as they are written: this model takes about a minute a page, and a minute of nothing reads as broken.
    if (typeof onDelta === 'function') {
      try {
        const s = await withDeadline(env.AI.run(PHOTO_WORKERS_AI, { messages, max_tokens: PHOTO_TOKENS, stream: true }), PHOTO_WORKERS_MS, 'Workers AI');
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
      const r = await withDeadline(env.AI.run(PHOTO_WORKERS_AI, { messages, max_tokens: PHOTO_TOKENS }), PHOTO_WORKERS_MS, 'Workers AI');
      const c = r?.choices?.[0];
      const text = String(r?.response ?? c?.message?.content ?? '').trim();
      return text ? { text, ...(c?.finish_reason === 'length' ? { cut: true } : {}) } : { error: 'the model sent an empty answer', kind: 'empty' };
    } catch (e) {
      return { error: String(e?.message || e).slice(0, 200), kind: 'provider' };
    }
  };
  // only: the model that wrote the first part of a long answer writes the rest of it.
  // think: how hard a model that thinks is asked to (it is not called effort: answeredModel adds an effort of its own).
  // onStage: 'again' when a wait is over, 'work' when a model has started (docs/adr/0019).
  const see = async (messages, { onDelta, onReroute, onStage, only = '', think = '' } = {}) => {
    const tried = new Map(); // the last thing each model said
    let failed = '', refusedKey = false;
    const ask = async (model) => {
      if (failed) onReroute?.(`${failed} is busy, switching to ${shortModel(model)}`);
      const r = model === PHOTO_WORKERS_AI ? await viaWorkers(messages, onDelta) : await viaOpenRouter(model, think)(messages, { onDelta, onAlive: () => onStage?.('work') });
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
    return { error: FREE_BUSY, kind: 'busy', detail: said.slice(0, 1200) };
  };
  return Object.assign(see, { quick });
}
