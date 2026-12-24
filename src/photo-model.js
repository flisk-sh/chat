// The free models that can see (docs/adr/0007), for a homework question. The order is the one the free AI has for words: OpenRouter's
// free models, then Workers AI on our own account with a small daily share.
import { DeadlineError, withDeadline } from './deadline.js';
import { overDailyLimit } from './limits.js';
import { readAiStream } from './say-stream.js';
import { FREE_BUSY, OPENROUTER_URL, SUBREQUESTS_RE, SUBREQUESTS_USED, oneModel, shortModel } from './model.js';

// Checked on 2026-12-23 against openrouter.ai/api/v1/models: free, and image is one of the inputs.
export const PHOTO_MODELS = ['google/gemma-4-31b-it:free', 'google/gemma-4-26b-a4b-it:free', 'nvidia/nemotron-3.5-super-vl:free'];
export const PHOTO_WORKERS_AI = '@cf/google/gemma-4-26b-a4b-it';
export const PHOTO_TOKENS = 8000; // several pages with every step written out
// The account's free Workers AI allowance is shared by all of Flisk, and one long answer costs far more than a chat reply.
export const PHOTO_WORKERS_PER_DAY = 15;
export const PHOTO_WORKERS_PER_PERSON = 3;
// Ten pages took it up to two minutes on 2026-12-24, so two minutes was too little.
export const PHOTO_WORKERS_MS = 240_000;

export function photoModel(env, fetchImpl = fetch, { id = '', trace = () => {} } = {}) {
  const viaOpenRouter = (model) => oneModel(env, fetchImpl, { ai: 'openrouter', url: OPENROUTER_URL, model, key: env.OPENROUTER_KEY, referer: true, maxTokens: PHOTO_TOKENS });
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
  return async (messages, { onDelta, onReroute, only = '' } = {}) => {
    const tried = [];
    let failed = '';
    const models = [...(env.OPENROUTER_KEY ? PHOTO_MODELS : []), PHOTO_WORKERS_AI].filter((m) => !only || m === only);
    for (const model of models) {
      if (failed) onReroute?.(`${failed} is busy, switching to ${shortModel(model)}`);
      const r = model === PHOTO_WORKERS_AI ? await viaWorkers(messages, onDelta) : await viaOpenRouter(model)(messages, { onDelta });
      if (!r.error) return { ...r, by: model };
      if (SUBREQUESTS_RE.test(r.error)) return { error: SUBREQUESTS_USED, kind: 'subrequests' };
      tried.push(`${shortModel(model)}: ${r.error}`);
      failed = shortModel(model);
    }
    trace({ kind: 'error', why: 'no free model read the photos', expected: 'photo', actual: 'none', detail: tried.join('; ').slice(0, 300) });
    // detail: why each model said no. The task set reads it; a person only sees "busy".
    return { error: FREE_BUSY, kind: 'busy', detail: tried.join('; ').slice(0, 600) };
  };
}
