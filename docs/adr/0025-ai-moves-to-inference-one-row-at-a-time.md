---
status: accepted
---
# The last AI calls move to inference one at a time, and each keeps its backup until it has a number

## Context

[The rule](../ai-via-inference.md) says that chat gets AI only through inference. The main answers do. These still call Workers AI directly, all of them counted in one daily share of 1,300 neurons (`src/ai-share.js`): the small classifiers and the backup answer (`src/model.js`), photos of homework (`src/photo-model.js`), alt text and reading a picture (`src/see.js`), drawn photos (`src/photo.js`) and speech to text (`src/voice.js`).

The plan for the move (#894) is from 2026-12-06 and sits on a branch that was never merged. Since then the share was added, and homework got a tested order of models ([0012](0012-homework-quality-mark.md), [0016](0016-one-question-waits-for-a-busy-free-model.md)). So the rule, the plan and the code say three different things.

Moving a call does not make it cheaper. Both sides spend the same free allowance of one Cloudflare account.

## Decision

1. **The rule stays as the goal.** No new kind of AI call is added to chat outside inference.
2. **Until a call moves, it goes through the share.** A direct call that is not counted there is a fault.
3. **One pull request moves one call**, in this order: speech to text, reading a picture, drawn photos, the classifiers, the backup answer. Homework is last, and moves only with a passing run of its task set.
4. **A call moves when three things are true**: inference answers it live, its result is not worse on at least ten real examples, and the neurons it needs move from chat's share to inference's budget in the same change.
5. **The backup answer stays outside inference while inference is what it backs up.** When inference is down, a backup inside it is down too. This is the one exception to the rule, and the rule's page says so.

## Considered options

- **Move everything at once, as #894 planned.** Rejected: six features would change on one day, and their inference side was tested only with made-up answers (#897).
- **Drop the rule.** Rejected: one place that knows the models, the price and the limits is worth having.

## Consequences

- #894 and #898 are rewritten to this order. #897 stays the check that inference answers live.
- For a while there are two budgets to read.
