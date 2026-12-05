# Serve a small fallback chat model with its own daily budget

Labels: `needs-triage`
Context: [ADR 0003](https://github.com/flisk-sh/chat/blob/claude/chat-inference-only-a3f9c1/docs/adr/0003-inference-first-then-migrate.md), row "Small fallback model". This is item 2 of 5.

## Problem

Chat's free choice falls back to a second model when Wolf fails. Today that fallback is Workers AI directly (`@cf/mistralai/mistral-small-3.1-24b-instruct` via `env.AI`). Chat must move off `env.AI`, but inference has no smaller model to serve in its place. Until it does, `inferenceFallbackModel` in `src/model.js` returns `flisk-wolf-chat`, the same model as Wolf. So when Wolf's shared daily budget runs out, the fallback fails too, and every free chat shows "busy" until midnight UTC.

## What chat sends

- `POST https://inference.flisk.si/v1/chat/completions` (OpenAI chat completions), with `Authorization: Bearer <INFERENCE_KEY>`.
- `model`: the value of `INFERENCE_FALLBACK_MODEL`.
- `messages`: the visitor's conversation, with chat's fallback rules appended to the system message.
- `max_tokens: 1024`, `temperature: 0`, `reasoning_effort: "low"`.
- `stream: true` when the visitor is watching the answer appear (voice talk and the chat page). The answer then comes back as `text/event-stream` with a final `data: [DONE]`.

## Requirements

- Serve a second chat model id, smaller than Wolf, through the same endpoint and key.
- It has its own daily budget and rate limit, separate from Wolf's. Wolf running out must not take this model down, and this model running out must not take Wolf down.
- Accept `stream: true` and `max_tokens: 1024`.
- Name it with `INFERENCE_FALLBACK_MODEL` in the catalog. Chat sets this env var; it is not hard-coded.
- Chat's own share is 300 per day (`INFERENCE_FALLBACK_PER_DAY`). Inference's limit is what caps the spend, so inference must enforce it.

## Acceptance tests

- [ ] Catalog entry exists for the chosen model id, with a rate and daily budget. Document the id in the README.
- [ ] A non-streaming request with `max_tokens: 1024` returns a `choices[0].message.content` and `finish_reason`.
- [ ] A streaming request returns SSE chunks, ends with `data: [DONE]`, and reports `finish_reason: "length"` when cut at 1024 tokens.
- [ ] Exhausting Wolf's daily budget does not make this model return an error, and exhausting this model's budget does not make Wolf return an error.
- [ ] Exhausting this model's budget returns a clear error (HTTP 429 or 503 with a message), and chat can detect it as a non-retryable failure.
- [ ] A request with `temperature: 0` and `reasoning_effort: "low"` is accepted, not rejected with 400.
- [ ] Limits are per API key, so chat's key and other callers do not share the budget.

## Done when

- All acceptance tests pass in `bun test`.
- Chat's `INFERENCE_FALLBACK_MODEL` is set to the new id, and `src/model.js` no longer falls back to `flisk-wolf-chat` for this route.
- The chat-side migration can then remove the `env.AI` call for `workersAiModel` (ADR 0003, step 2).

## Open questions

- Which smaller model id to serve. ADR 0003 lists this as unsettled.
- Whether the daily cap lives in inference's config or in its per-key limits.
