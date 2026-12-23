---
status: accepted
---
# Every fallback order is written in one register

## Context

Chat tries one thing after another in many places: a model, then a backup model; Jev, then word lists; a fleet computer, then the Linux in the tab. Nobody could say how many such orders there are, or where each is written. A count on 2026-12-23 found 25 in chat alone. Six were in an ADR. The rest were in code and in comments.

Three of them did the same work, reading a photo, with three different lists of models. Nobody had chosen that. It happened because each list was written without seeing the others.

## Decision

1. **`docs/fallbacks.json` lists every order in chat.** For each: what is tried, in which order, what makes chat take the next one, the limits, who pays, the file and the name in the code, and the ADR that decided it, or "none".
2. **It is a register, not a program.** Each file keeps its own code. A model order, a search, a count in a database and a choice of computer are too different to run from one format.
3. **A test keeps it true** (`test/fallback-register.test.js`):
   - every entry names a file and a word that are really in the code;
   - a file in `src/` that names a model is in the register.
4. **A new order is added to the register in the same change.** A change to an order changes its entry.
5. **Holes are written down too** (`holes`): places where chat stops though it could go on, or does one job in several ways. A hole is closed by its own change.
6. **Other repositories keep their own register.** Chat's file only names their orders (`elsewhere`), so a reader knows they exist. Reading a page is the one order that is shared: it is data in the `flisk-connectors` package (connectors ADR 0146).

## Considered options

- **One file of rules that every repository runs from.** Rejected: the repositories deploy apart, so each would keep a copy, and connectors already has five scripts that only compare copies. The orders also have no common shape.
- **A CI guard that finds an order in code by itself.** Rejected: an order is a list, a loop, a sort by price, a `try` or an `if`. A text search for "fallback" misses most of them and finds every translated sentence.
- **Delete an order nobody used for a month.** Not now: chat keeps 1 good request in 100 in its traces, so a rare path looks dead when it is not. It needs a counter per order first.
- **An ADR for each order.** Rejected: 19 more documents, each a paragraph long.

## Consequences

- The test cannot see an order that names no model, such as a new `try` around a search. That one depends on the person who writes it.
- The numbers in the register (limits, rests) are copied from the code by hand. The test checks that the code is there, not that the numbers match.
- The five holes are open. The first two matter most: a fleet computer that does not start ends the task, and three lists of vision models.
