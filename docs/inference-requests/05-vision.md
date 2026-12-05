# Vision: chat completions that accept an image

Suggested label: `needs-triage`. Tracks row "Vision" of `flisk-sh/chat` `docs/adr/0003-inference-first-then-migrate.md`.

## Problem

Chat reads pictures by calling Workers AI directly (`env.AI.run`) in `src/see.js`: alt text for attached photos (300 tokens), OCR of attached photos (1200 tokens), and descriptions of pictures that @askflisk answers point at (600 tokens). Chat cannot migrate this row until inference serves a vision model, and the `[ai]` binding stays in `wrangler.toml` until it does.

## Request shape chat needs

`POST /v1/chat/completions` (OpenAI style), one image per request:

```json
{
  "model": "<first model in the order below>",
  "max_tokens": 300,
  "messages": [{
    "role": "user",
    "content": [
      {"type": "text", "text": "<prompt>"},
      {"type": "image_url", "image_url": {"url": "data:image/png;base64,<...>"}}
    ]
  }]
}
```

- Image: base64 data URI with a mime type. PNG, JPEG and WebP. Decoded size up to 3,000,000 bytes.
- Reply: plain text in `choices[0].message.content`. An empty string means "no text readable".
- Non-streaming. `max_tokens` is set per call by chat (300, 600 or 1200).

## Model order and fallback

1. `@cf/meta/llama-3.2-11b-vision-instruct`
2. `@cf/llava-hf/llava-1.5-7b-hf`

Try them in order. Move to the next model when a call errors or returns empty content. Return the first non-empty text, and set `model` in the response to the model that answered. If both fail, return 503 with an error body, never a 200 with invented text.

Limits: a per-login limit and a budget in inference's own limits, with a catalog entry and rate for the vision models (these replace the vision share of chat's `WORKERS_AI_PER_DAY` and `WORKERS_AI_PER_PERSON`).

## Acceptance tests

- A PNG and a JPEG fixture, each under 3 MB, return 200 with non-empty `choices[0].message.content` and `model` set to the first vision model.
- First model stubbed to error: the second model answers, and `model` names it.
- First model stubbed to return empty content: the second model is tried.
- Both models failing: 503, no 200.
- Decoded image of 3,000,001 bytes: 413, and no model is called.
- `max_tokens` is passed through: a recorded request shows 300 when chat asks for 300.
- Over the per-login limit: 429, and no model is called.
- Chat's existing tests for `src/see.js` and `src/alt-text.js` pass against this endpoint, and none is deleted.

## Open questions

- The fallback model id is unsettled (ADR 0003, Consequences). Confirm before the catalog entry is written.
