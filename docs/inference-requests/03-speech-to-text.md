# Speech to text (Whisper) endpoint for chat

Labels: `needs-triage`
Part of ADR 0003 (chat's model calls move to inference), row "Speech to text".

## Problem

Chat's mic button sends a recording to Workers AI Whisper directly (`env.AI.run('@cf/openai/whisper-large-v3-turbo')` in `src/voice.js`, `transcribe`). ADR 0003 says all model calls from chat go through inference. Chat cannot migrate this row until inference serves transcription with the same behaviour.

## Endpoint shape chat needs

- `POST` with JSON body `{ "audio": "<base64 audio>" }`. Chat sends base64, not multipart. An OpenAI-style `/v1/audio/transcriptions` is acceptable only if the JSON form above also works, so chat's change stays small.
- Success `200`: `{ "text": "...", "transcription_info": { "language": "en" }, "segments": [ { "no_speech_prob": 0.01, "avg_logprob": -0.2 } ] }`. Chat reads `text`, the language code, and the segment scores (used to drop noise-only clips).
- Errors: `400` for missing or non-base64 audio, `413` for audio over the size limit, `503` when transcription is not set up, `502` or `429` for model failure. Chat turns any error into a short message, so the body should be a one-line `error` string.

## Latency

- Typical: about 1 s per clip.
- Sometimes 3-6 s while waiting in a queue (measured 2026-11-14).
- Chat hedges: it starts a second identical request at 1100 ms (`WHISPER_HEDGE_MS`) and takes whichever answers first. Inference should not hold a request back to save budget. It should answer or fail fast.
- Duplicate requests for the same clip must be safe and both succeed.

## Limits

- Audio at most 1,400,000 base64 characters (about 1 MB, a minute of speech). Larger returns `413`.
- Hedging can send two calls per recording. The per-login and daily budgets must count both.
- Rate and budget are separate from the chat model budget, so a busy chat model does not stop the mic.

## Acceptance tests

1. A 5 s English clip returns the right text and `language: "en"`, p50 under 1.5 s over 20 runs.
2. A clip where the second request is needed: with one request artificially delayed 5 s, the answer arrives within about 1.2 s.
3. A 1,400,001-character body returns `413` without calling the model.
4. A body with `audio` missing or containing non-base64 characters returns `400`.
5. A silent 3 s clip returns segments with `no_speech_prob` above 0.6 for every segment, so chat's `phantom()` check works.
6. A Spanish clip returns `language: "es"`.
7. Each login over its per-login limit gets `429` and the count includes hedged calls.
8. Model unavailable returns a `502` or `503` with a one-line `error`, never an empty `200`.

## Out of scope

Live streaming transcription, speaker labels, and translation.
