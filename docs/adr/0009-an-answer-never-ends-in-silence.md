---
status: accepted
---
# An answer never ends in silence

## Context

A person asked twice, saw "Thinking", then nothing: no answer and no error. They left. Three faults in the code give exactly that:

1. The call to the free AI, to an OpenRouter backup and to a person's own key had no time limit. A model that took the request and never answered held the task for ever, and the backups were never tried.
2. When the stream from the server broke off, the page took it for a finished answer and showed an empty turn.
3. On a phone that lost its network, the page waited on a dead connection with no limit.

Which of the three that person met is not known: chat keeps no record of a request that never ended.

## Decision

1. **Every model call has a limit** (`src/deadline.js`): one for the first sign of life and one for a pause between pieces. The free AI and its backups also have one for the first word of the answer, because a model that keeps thinking sends pieces and never a word. When it passes, the next model is tried. The free AI then rests for two minutes, so the next step does not wait again. A person's own key gets longer, because reasoning models think for minutes, and is not asked again after a time-out.
2. **The small helper calls** (which kind of ask, is it a picture, is the reply good) have a limit of a few seconds. Without an answer chat goes on as if they were not there.
3. **The server sends a `ping` every 10 seconds** while it works. The page gives up after 45 seconds with nothing at all, and says so.
4. **A stream that ends without `done` is a failure.** The page keeps the words that came and shows an error with Try again.
5. **Try again sends the photos of a homework question again.**
6. **"Try again in a minute" is only said when that can help.** When the day's free allowance of both Wolf and Workers AI is used up, the message says the free AI may stay busy until tomorrow.

## Considered options

- **Only a limit in the page.** Rejected: the person would get an error where a backup model could have answered.
- **One limit for the whole answer.** Rejected: a long answer that is still being written would be cut.

## Consequences

- A new model route goes through `oneModel`, or brings its own limit.
- A new way to stream a task to the page sends `ping` and ends with `done`.
