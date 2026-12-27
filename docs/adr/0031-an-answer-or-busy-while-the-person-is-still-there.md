---
status: accepted
---
# An answer, or "busy", while the person is still there

## Context

[Flisk Traces](https://traces.flisk.si) showed on 2026-12-27 that people waited 70 s and more and then read "The free AI is busy right now". [0009](0009-an-answer-never-ends-in-silence.md) gave every model call its own limit, and [0029](0029-everyone-gets-their-own-free-answers.md) set the order. What was left:

| What was seen | Why |
| --- | --- |
| Long waits before "busy" | Every backup had its own limit, and the person waited for the sum. The limits in the code add up to over four minutes |
| Empty answers, "finish reason: length" | The model used all its tokens for thinking, also at low effort |
| 413 "body too large" | Inference took 65,536 characters. An ask for an interface, such as a dashboard, with a connector on carries about 77,000 characters of instructions, so it failed every time |
| 404, "not available" | A model that is gone was asked again after three minutes |
| "Asked in English, answered in Greek" | Most likely a false alarm: one Greek sign, such as α or Δ in a physics answer, counted as Greek. In a question it made chat answer in Greek |
| An empty day listed as a bug | "Used up for today" was sent as an error, like a real failure |

## Decision

1. **All backups of one answer share one time.** 70 s to the first word, or 110 s for an answer in one piece. One request gets at most 25 s or 50 s of it. When the time is over, no other backup is asked. An answer that is being written is not cut.
2. **The free AI gets 60 s to its first sign of life.** Inference gives up its own backups after 45 s ([its ADR 0007](https://github.com/flisk-sh/flisk-inference/blob/main/docs/adr/0007-a-backup-answers-in-time-or-says-busy.md)).
3. **The rounds share a minute too.** Chat goes round again only while all rounds together took under a minute.
4. **Free text backups are asked not to think.** A model that refuses that is asked to think little. Homework did the same in [0020](0020-homework-is-written-without-thinking-first.md).
5. **Inference takes 131,072 characters now** ([its ADR 0008](https://github.com/flisk-sh/flisk-inference/blob/main/docs/adr/0008-a-request-may-be-128-kb.md)).
6. **What will fail for certain is not asked:** a question that is too long for a model, and for an hour a model that the error names as missing.
7. **A text is Greek when it has two Greek words,** or one and at least one Greek letter for every three Latin ones.
8. **A pot that is empty is a limit** (`capped` in the traces). "Busy" stays an error: somebody got no answer.

## Considered options

- **Ask several models at once and take the first answer.** Rejected in [0016](0016-one-question-waits-for-a-busy-free-model.md): it uses up the free requests of the day faster.
- **Only shorter limits for each model.** Rejected: the next backup that somebody adds makes the sum longer again.
- **More free providers, or 10 credits once at OpenRouter.** Both give more answers. They need an account, terms or money, so Albert decides. The options are in 0029.

## Consequences

- Free models can still all be busy. No code changes that. The person now reads it sooner.
- A backup answers without thinking first, so a hard question can come out weaker.
- A new backup takes its time from the shared one, with `within()` in `modelFrom`.

## What keeps it so

`test/fallback.test.js` (shared time, thinking, length, missing models), `test/openui-connectors.test.js` (the longest instructions still reach Wolf), `test/trace.test.js` and `test/lang.test.js` (Greek signs, used up or busy).
