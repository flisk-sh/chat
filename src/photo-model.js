// The free models that can see (docs/adr/0007), for a homework question. The order is the one the free AI has for words: OpenRouter's
// free models, then Workers AI on our own account with a small daily share.
import { WORKERS_AI_MS, withDeadline } from './deadline.js';
import { overDailyLimit } from './limits.js';
import { FREE_BUSY, OPENROUTER_URL, SUBREQUESTS_RE, SUBREQUESTS_USED, oneModel, shortModel } from './model.js';

// Checked on 2026-12-23 against openrouter.ai/api/v1/models: free, and image is one of the inputs.
export const PHOTO_MODELS = ['google/gemma-4-31b-it:free', 'google/gemma-4-26b-a4b-it:free', 'nvidia/nemotron-3.5-super-vl:free'];
export const PHOTO_WORKERS_AI = '@cf/google/gemma-4-26b-a4b-it';
export const PHOTO_TOKENS = 8000; // several pages with every step written out
// The account's free Workers AI allowance is shared by all of Flisk, and one long answer costs far more than a chat reply.
export const PHOTO_WORKERS_PER_DAY = 15;
export const PHOTO_WORKERS_PER_PERSON = 3;

export function photoModel(env, fetchImpl = fetch, { id = '', trace = () => {} } = {}) {
  const viaOpenRouter = (model) => oneModel(env, fetchImpl, { ai: 'openrouter', url: OPENROUTER_URL, model, key: env.OPENROUTER_KEY, referer: true, maxTokens: PHOTO_TOKENS });
  const workersFull = async () => (await overDailyLimit(id || 'nobody', { cache: env.LIMIT_CACHE, limit: PHOTO_WORKERS_PER_PERSON, scope: 'photo-ai-person' }))
    || overDailyLimit('everyone', { cache: env.LIMIT_CACHE, limit: PHOTO_WORKERS_PER_DAY, scope: 'photo-ai' });
  const viaWorkers = async (messages) => {
    if (!env.AI) return { error: 'no Workers AI binding', kind: 'provider' };
    if (await workersFull()) return { error: 'the photo share of Workers AI is used up for today', kind: 'limit' };
    try {
      const r = await withDeadline(env.AI.run(PHOTO_WORKERS_AI, { messages, max_tokens: PHOTO_TOKENS }), WORKERS_AI_MS * 2, 'Workers AI');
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
      const r = model === PHOTO_WORKERS_AI ? await viaWorkers(messages) : await viaOpenRouter(model)(messages, { onDelta });
      if (!r.error) return { ...r, by: model };
      if (SUBREQUESTS_RE.test(r.error)) return { error: SUBREQUESTS_USED, kind: 'subrequests' };
      tried.push(`${shortModel(model)}: ${r.error}`);
      failed = shortModel(model);
    }
    trace({ kind: 'error', why: 'no free model read the photos', expected: 'photo', actual: 'none', detail: tried.join('; ').slice(0, 300) });
    return { error: FREE_BUSY, kind: 'busy' };
  };
}
