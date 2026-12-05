---
status: proposed
---
# Chat's model calls: build the features in inference first, then migrate chat

The owner's rule is that every model call from chat goes through inference (inference.flisk.si, `flisk-sh/flisk-inference`). See [ai-via-inference.md](../ai-via-inference.md). Chat still reaches Workers AI directly (`env.AI`) in six places. Inference does not serve all of them yet, so **inference gets the features first; chat is migrated only after they are live there.** Moving chat first would trade working features for guesses about endpoints that may not exist.

## What inference must offer before chat migrates

| Chat call today | Where | What inference must serve |
|---|---|---|
| Jev typed choices: image or not, language and kind of ask, reply grade | `imageIntent`, `decide`, `gradeReply` in `src/model.js` | A structured-choice endpoint (or a classifier model id) that takes a state and questions with criteria and returns `{ answers: { <question>: { choice, confidence } } }`, cheap enough to run on every ask. The shared request cap must not be spent on it. |
| Small fallback model (`@cf/mistralai/mistral-small-3.1-24b-instruct`) | `workersAiModel` in `src/model.js` | A second, smaller chat model id with streaming, separate from Wolf's daily budget, so Wolf running out does not take it down too. |
| Speech to text (Whisper) | `src/voice.js` | An audio transcription endpoint (OpenAI-style `/v1/audio/transcriptions` or equivalent) with the same ~1 s typical latency. |
| Picture drawing (FLUX.1 schnell) | `src/photo.js` | An image generation endpoint. |
| Vision: alt text and photo OCR (Llama 3.2 vision, LLaVA) | `src/see.js` | Chat completions that accept an image, on a vision model. |

Each row needs, in inference: a catalog entry, a rate and budget, limits per login, and a test. The chat-side limits (`WORKERS_AI_PER_DAY`, `WORKERS_AI_PER_PERSON`) move into inference's own limits.

## Order

1. Inference adds the five capabilities above (one issue in `flisk-sh/flisk-inference` per row).
2. Chat migrates one row at a time, each with its tests moved to the inference path and no behaviour check deleted.
3. When the last row is migrated, chat removes the `[ai]` binding from `wrangler.toml`, and a guard test fails if `src/` mentions `env.AI` or `ai.run`.

## Not part of this

The bring-your-own-key providers (Anthropic, OpenAI, OpenRouter with the visitor's own key) are the visitor's spend, not the product's. They stay unless the owner decides otherwise.

## Consequences

- Until step 1 is done, the migration branch (`claude/chat-inference-only-a3f9c1`) is not merged.
- Unsettled: the model id of the small fallback and of the classifier, and whether Jev's structured questions stay a special endpoint or become a prompt on a chat model.
