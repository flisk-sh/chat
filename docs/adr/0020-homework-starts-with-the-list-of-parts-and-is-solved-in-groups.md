---
status: proposed
---
# Homework starts with the list of its parts and is solved in groups

## Context

[0019](0019-homework-says-what-it-does-and-goes-part-by-part.md) made the wait honest and the answer better, and not faster. The same six pages of a real lab, sent to the live site once before and once after it: the first word came after 67 s and then after 141 s. The model was not busy the second time. It started after 1.6 s and thought about the whole lab before it wrote a word.

## Decision

1. **The list of the parts is its own short question**, asked first: every free model once, no waits, 15 s at most, no thinking. The student sees what the work consists of in seconds. Without a usable list the solution is asked for in one go, as before.
2. **The parts are solved in groups, one after another.** The model thinks about the first group and writes it, then about the next. Each question holds the pages, the list and everything that is already written.
3. **How many groups, and how hard the model thinks, is decided by measuring** on the real models. A question marked `trial: true` may name a plan for that (`homework.plan`); everybody else gets the plan in the code.

## Considered options

- **The list from another model, at the same time as the solution.** Rejected: the solution would have its own list, with other names and another count.
- **The groups side by side.** Rejected in [0016](0016-one-question-waits-for-a-busy-free-model.md): it is what the free models refuse first, and one table needs all series.
- **Shorter rules.** Not alone: the rules of 0019 are what made the table right.

## Consequences

- One homework question is several questions to the free models: they share a daily limit.
- A group can be refused in the middle. What is written stays, with Try again.
