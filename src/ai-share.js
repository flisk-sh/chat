// Chat's share of the account's free Workers AI allowance. Cloudflare gives the whole account 10,000 neurons a day (reset
// at 00:00 UTC) and every Flisk service on it draws from the same pot: on 2026-12-25 it was empty before noon and
// translate.flisk.si could not translate. The per-feature limits (limits.js, photo.js, photo-model.js) count requests, one
// feature at a time; this one counts neurons, for all of chat's calls together. Each service has a share: flisk-sh/.github ADR-0012.
// Wolf, the free AI that answers first, is not counted here: it runs in flisk-inference, which counts its neurons in its own daily budget
// (DAILY_NEURONS there). Its answers do not say here what they cost, and counting them twice would use up this share in a few answers.

// Neurons per token, [in, out], from https://developers.cloudflare.com/workers-ai/platform/pricing/
const RATES = {
  '@cf/mistralai/mistral-small-3.1-24b-instruct': [0.031876, 0.050488],
  '@cf/qwen/qwen3.8-27b': [0.040909, 0.290909], // Wolf, in flisk-inference: only for the guess in model.js
  '@cf/google/gemma-4-26b-a4b-it': [0.009091, 0.027273],
  '@cf/meta/llama-3.2-11b-vision-instruct': [0.00441, 0.061493],
};
const DEAREST = [0.06, 0.290909]; // a model without a price here is counted high, so a new one cannot overspend unseen
const JEV = 5; // a guess: it has no public price
const HELPER_PART = 0.5; // Jev only helps (chat has word lists for it), so it may not use the second half of the share
// Homework from photos (photo-model.js) uses this model, and see.js as a backup. One homework answer can be 8,000 tokens (218 neurons),
// so six would empty the share. It keeps to the first half, and is counted at its longest: several at once cannot pass the half together.
const HOMEWORK_MODEL = '@cf/google/gemma-4-26b-a4b-it';
const TYPICAL_ANSWER = 300; // tokens: most answers stop well before max_tokens
const PICTURE_TOKENS = 2000; // a guess for one picture
const WHISPER_SECOND = 46.63 / 60;

const textLength = (content) => (Array.isArray(content) ? content.reduce((n, p) => n + (p?.type === 'image_url' ? PICTURE_TOKENS * 3 : String(p?.text ?? '').length), 0) : String(content ?? '').length);

// Seconds of sound in a base64 recording: exact for 16 kHz WAV, a guess for a compressed one.
const soundSeconds = (base64) => (base64.length * 0.75) / (base64.startsWith('UklGR') ? 32_000 : 6000);

// What a call will about cost. It is counted before the call, and corrected when the answer says what it used.
export function aboutNeurons(model, input = {}) {
  if (typeof input.audio === 'string') return soundSeconds(input.audio) * WHISPER_SECOND;
  if (/flux-1-schnell/.test(model)) return 4 * 4.8 + (input.steps ?? 4) * 9.6; // 1024 x 1024 is four tiles
  if (/\/jev$/.test(model)) return JEV;
  const [perIn, perOut] = RATES[model] ?? DEAREST;
  const chars = (input.messages ?? []).reduce((n, m) => n + textLength(m.content), 0) + String(input.prompt ?? '').length;
  const answer = input.max_tokens ?? TYPICAL_ANSWER;
  return (chars / 3 + (input.image ? PICTURE_TOKENS : 0)) * perIn + (model === HOMEWORK_MODEL ? answer : Math.min(answer, TYPICAL_ANSWER)) * perOut;
}

// What it did cost, when the answer says so.
function spentNeurons(model, answer) {
  const { prompt_tokens: read, completion_tokens: wrote } = answer?.usage ?? {};
  if (Number.isFinite(read) && Number.isFinite(wrote)) {
    const [perIn, perOut] = RATES[model] ?? DEAREST;
    return read * perIn + wrote * perOut;
  }
  const seconds = answer?.transcription_info?.duration;
  return Number.isFinite(seconds) ? seconds * WHISPER_SECOND : undefined;
}

// Passes a streamed answer on unchanged and reports the token counts from its last lines, if it has them.
function watchUsage(stream, report) {
  const dec = new TextDecoder();
  let tail = '';
  return stream.pipeThrough(new TransformStream({
    transform(chunk, out) {
      tail = (tail + dec.decode(chunk, { stream: true })).slice(-2000);
      out.enqueue(chunk);
    },
    async flush() {
      const last = [...tail.matchAll(/"usage":(\{[^{}]*)/g)].pop()?.[1] ?? '';
      const count = (name) => Number(new RegExp(`"${name}":(\\d+)`).exec(last)?.[1] ?? NaN);
      await report({ usage: { prompt_tokens: count('prompt_tokens'), completion_tokens: count('completion_tokens') } });
    },
  }));
}

// What the day's total must be under for this call to start.
// later: for a person who already had their first answers today (limits.js), so only the first half.
function ceiling(model, budget, about, later) {
  if (model === HOMEWORK_MODEL) return budget * HELPER_PART - about;
  return later || /\/jev$/.test(model) ? budget * HELPER_PART : budget;
}

// One row a day in `limits` (schema.sql): scope 'ai-share', id '*' (not a possible login), n = neurons. A day that has
// reached its budget is refused, so it can end over it by about one call.
const TAKE = "INSERT INTO limits (day, scope, id, n) VALUES (?1, 'ai-share', '*', ?2) ON CONFLICT(day, scope, id) DO UPDATE SET n = n + ?2 WHERE n < ?3 RETURNING n";
const GIVE_BACK = "UPDATE limits SET n = MAX(0, n - ?2) WHERE day = ?1 AND scope = 'ai-share' AND id = '*'";

// Workers AI behind the share: the same run(), which throws once today's share is used up. Every caller
// already handles a failed call (the next free model, a picture from elsewhere, "try again"). Without a table or a budget
// (tests, a local run) nothing is counted.
export function sharedAI(env, { waitUntil = () => {}, now = Date.now } = {}) {
  const { AI: ai, DB: db } = env;
  const budget = Number(env.AI_SHARE_NEURONS);
  if (!ai?.run || !db || !(budget > 0)) return ai;
  const run = async (later, model, input, ...rest) => {
    const day = new Date(now()).toISOString().slice(0, 10);
    const about = Math.ceil(aboutNeurons(model, input));
    let counted = true;
    try {
      if (!(await db.prepare(TAKE).bind(day, about, ceiling(model, budget, about, later)).first())) throw Object.assign(new Error("chat's share of the daily free allocation of Workers AI is used up"), { full: true });
    } catch (e) {
      if (e.full) throw e;
      counted = false; // a counter that is down must not stop chat: Cloudflare's own limit still holds
      console.error('ai share: not counted:', e?.message || e);
    }
    const settle = async (spent) => {
      const back = about - Math.ceil(spent);
      if (counted && back !== 0) await db.prepare(GIVE_BACK).bind(day, back).run().catch((e) => console.error('ai share: not given back:', e?.message || e));
    };
    let answer;
    try {
      answer = await ai.run(model, input, ...rest);
    } catch (e) {
      await settle(0); // a call that failed cost nothing
      throw e;
    }
    if (typeof answer?.pipeThrough === 'function') return watchUsage(answer, (r) => settle(spentNeurons(model, r) ?? about));
    await settle(spentNeurons(model, answer) ?? about);
    return answer;
  };
  // waitUntil: a call that nobody waits for any more (a hedge, a time-out) is still corrected when it ends.
  const kept = (later) => (...call) => {
    const work = run(later, ...call);
    waitUntil(work.catch(() => {}));
    return work;
  };
  return { run: kept(false), later: { run: kept(true) } };
}
