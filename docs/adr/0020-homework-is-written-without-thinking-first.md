---
status: accepted
---
# Homework is written without thinking first

## Context

[0019](0019-homework-says-what-it-does-and-goes-part-by-part.md) made the wait honest and the answer better, and not faster. Particle-1 thinks about the whole work before it writes a word, also when it is asked to think little (`low`, [0016](0016-one-question-waits-for-a-busy-free-model.md)). A trial compared the ways on the live site on 2026-12-24, with the six pages of a real lab, one run each:

| Way | First word after the model started | Whole answer | Result |
| --- | --- | --- | --- |
| As it was: thinks little, one question | 139 s | 209 s | good, no theoretical period |
| List of parts first, then three groups, thinks little | the list after 3 s, the solution not timed | broke off after the first group | the second group met a queue for 90 s |
| **Does not think, one question** | **0.4 s** | **63 s, 11 s of it in the queue** | the best one: one table, all conditions, theoretical periods |

Without thinking, five questions of the task set on seven pages gave 38 of 39 right results and no invented measurement. The new university lab had 12 of 12. That is a part of the set, so it is not the mark of [0012](0012-homework-quality-mark.md).

## Decision

1. **Particle-1 is asked not to think** (`reasoning.effort: none`). This replaces point 7 of 0016.
2. **It stays one question.** The list of parts and the groups of the trial are taken out again.
3. **Nothing is confirmed without a measurement.** The fast answer wrote "the ratio is confirmed" under a table with no measured value. The rules now forbid that.
4. **The page does not promise 1 to 2 minutes** any more.

## Considered options

- **Groups of parts.** Rejected: each group waits in the queue again, and the queue is now the longest part.
- **A plan that a trial can choose** stays in the code. Rejected: it has done its work.

## Consequences

- What is left of the wait is the queue at the free models: 10 s to over a minute, and sometimes "busy". That is not solved here.
- **It reads less carefully.** Two questions in a row of the real lab ask about the length, and five of six answers told about the mass in place of the first one. The one right answer came from the model that thought first. The rules now ask to write each question out before the answer, and the task set has such a pair.
- A task that needs long reasoning may come out worse. The whole set has to run before `HOMEWORK` goes to "1".
