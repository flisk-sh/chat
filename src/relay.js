// Calls with a key that chat holds (a person's own, or chat's for free OpenRouter models) go through inference (ADR 0038):
// its `Relay` entrypoint passes them on and keeps nothing. The direct call stays as the backup, for when inference itself cannot
// answer: what the provider says, an error too, passes through and is not asked twice.
const RELAY_URL = 'https://inference.flisk.si/relay';
export const RELAYED = new Set([
  'https://api.anthropic.com/v1/chat/completions',
  'https://api.openai.com/v1/chat/completions',
  'https://openrouter.ai/api/v1/chat/completions',
  'https://api.martllm.com/v1/chat/completions',
]);

export function relayFetch(env, direct) {
  if (!env.RELAY) return direct;
  return async (url, init) => {
    if (!RELAYED.has(url)) return direct(url, init);
    try {
      const res = await env.RELAY.fetch(RELAY_URL, { ...init, headers: { ...init.headers, 'x-flisk-target': url } });
      if (!res.headers?.has('x-inference-error')) return res;
      console.warn('relay through inference:', res.status);
    } catch (e) {
      if (init?.signal?.aborted) throw e;
      console.warn('relay through inference:', String(e?.message || e).slice(0, 200));
    }
    return direct(url, init);
  };
}
