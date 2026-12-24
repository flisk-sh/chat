---
status: accepted
---
# A homework question waits for a busy free model, and the models of several companies are asked

## Context

On 2026-12-24 the homework path met real models for the first time. The answers were right and mostly did not come:

- Chat knew three free models that see. Two of them, both Gemma, are run by one company. Its queue stopped both, the third was down, and chat gave up after two seconds.
- An expired key looked the same as a queue: "the free AI is busy". It took a day to find.
- `particle-1`, added that day, had every result right on each page it answered: 67 of 67 page by page, and 61 of 61 twice with ten photos in one message. It was often busy too, and often answered a minute later.
- Two ten-photo answers broke off after about 250 s. The request used far more processor time than Cloudflare promises a free Worker. The log of a broken one was not caught, so the cause is likely, not proven.

## Decision

1. **The first model is the one with the best result in the task set** ([0012](0012-homework-quality-mark.md)): Particle-1, then the Gemmas and Nemotron. A model that never answered is taken out, not kept at the end.
2. **More than one company** has to be in the list.
3. **Busy is not the end.** The models that said "later" are asked again after 5, 15, 30 and 30 s. The page shows each wait. Workers AI, with its small daily share, comes after the second round.
4. **Not asked again**: a model that timed out, a daily limit, and a refused key.
5. **A refused key is its own error in the traces.** The key itself is replaced by the rotator (flisk-sh/secrets ADR 0036).
6. **Reading an answer has to be cheap**: one timer for a stream, thinking is not parsed, and words go to the page a line at a time.
7. **Particle-1 is asked to think less.** With full thinking two pages took two to three minutes. The results stayed right. Since [0020](0020-homework-is-written-without-thinking-first.md) it is asked not to think.

## Considered options

- **Ask all models at once and take the first answer.** Rejected: it uses the daily share of free requests four times faster, and the fastest model is not the best one.
- **Send the pages in pairs, side by side.** Rejected: a task can go on to the next page, and side by side requests are what the free models refuse first.
- **A paid model when all are busy.** Rejected: chat runs on free plans only.

## Consequences

- A person may wait up to about a minute and a half before the answer starts, and can still get "busy".
- Good results depend on one free model. If it goes away, the task set has to choose the next one before homework stays on.
- The order is in `docs/fallbacks.json` ([0013](0013-fallback-register.md)).
