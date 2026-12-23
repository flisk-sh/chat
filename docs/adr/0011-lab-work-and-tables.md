---
status: accepted
---
# Lab work: calculate what follows, never invent a measurement

## Context

The task that started this was a lab work with a table. Part of the table could be calculated. The rest had to be measured with a stopwatch. Another chat left the whole table empty at first, and on a second request filled what it could and put dashes in the rest. The person trusted it because of the dashes. A model that fills in "typical" values makes a lab report that is false and looks right.

## Decision

A cell of a table is one of three kinds:

| Kind | Example | What chat writes |
| --- | --- | --- |
| Given: printed on the page or written by the person | length 0,25 m | the same value |
| Follows from given values by a formula | T = 2π√(l / g) | the value, and the calculation once |
| Can only be measured, or depends on a measured value | time of 10 swings, period from it, error | — |

1. **The whole table is in the first answer**, also when some cells are —.
2. **No invented measurement**, and no "typical" or "example" one either.
3. **Under a table with — one line names what has to be measured** and asks for it.
4. **Adding measurements later**: the person writes them in the next message in their own words ("10,1 с, 14,3 с і 18,2 с"). The photos are kept, so nothing is attached again. Chat writes the whole table once more with those values, works out everything that depends on them, and finishes the conclusion. What is still missing stays —.
5. **A page that already has the measurements** is worked out to the end.

## Considered options

- **A table with fields to type into.** Not now: the person copies by hand, and one message with the numbers is less work on a phone.
- **Example values, marked as examples.** Rejected: the mark is lost when the table is copied.
- **Leave the table out and explain how to fill it.** Rejected: that is the answer that needed a second request.

## Consequences

- Nothing in the code can prove that a number was measured. The rule is in the prompt, and the task set ([0012](0012-homework-quality-mark.md)) has a lab work where one filled measured cell fails the whole run.
- After a reload the photos are gone and have to be attached again.
