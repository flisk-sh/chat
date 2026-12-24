---
status: accepted
---
# A link lets a tester use homework before it is on for everybody

## Context

[0012](0012-homework-quality-mark.md) keeps homework off for people until the task set passes. The pages of that set are made by code. Only a person with a real workbook can say if it reads real paper, and that person could not open it. The server already takes a question marked `trial: true`, from the task set.

## Decision

1. **`chat.flisk.si/uk/?homework=try` turns homework on in that browser**, in any language of the page. It stays on after the link is closed. `?homework=off` turns it off.
2. **The page tells the tester** that this is a test and that the answers need checking.
3. **The page sends `trial: true`** with the question. The daily limits are the same as for everybody.
4. **The switch for everybody does not move.** `HOMEWORK` stays "0" until a kept result passes.
5. **When homework is on for everybody the link does nothing.** Then the code of this ADR is deleted.

## Considered options

- **Switch it on for everybody now.** Rejected: no full run has passed yet, and a wrong solution is copied into a notebook.
- **A list of testers by login.** Rejected: the person who tests is a guest and does not want an account.
- **A secret in the link.** Rejected: nothing is protected by it. The mode costs what any free question costs.

## Consequences

- Anybody with the link is a tester. That is accepted.
- What a tester finds is a finding, not a mark: it does not replace the task set. Their photos are never put in this repository.
- A browser that clears its data forgets the choice, and the link has to be opened again.
