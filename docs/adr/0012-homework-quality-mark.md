---
status: accepted
---
# Homework is shown to people only after it passes a set of real tasks

## Context

Every model reply in the first tests was written by hand in the test. They show that the photos arrive and the answer is shown. They say nothing about whether a free model can read a crooked page in Ukrainian and solve it. A wrong solution is worse than none: it is copied into a notebook.

## Decision

1. **A set of ten pages** (`evals/homework`): a pendulum lab with a table, physics, algebra, geometry that can only be solved from the drawing, chemistry, Ukrainian language, a dark and crooked photo, four sheets in one photo, an English lesson, and a lab with the measurements given. In Ukrainian, at school level, with several tasks on each page.
2. **The answers are known beforehand** and checked by code (`score.mjs`), never by a model.
3. **It runs through the real path**: `POST /api/run` on the real server, with the same prompt, the same free models and the same order of backups as for a person.
4. **The mark.** All of these, or the mode stays off:
   - at least **85 %** of all the checked results are right;
   - no page is under **50 %**;
   - **no invented measurement**;
   - every answer is in the right language.
5. **The switch is `HOMEWORK` in `wrangler.toml`.** It is "0" until a run passes. The code can be on the server before that, because the set needs the real models and their keys are only there. With "0" nobody but a tester ([0017](0017-a-link-for-testers-of-homework.md)) sees the choices, and photos work as they did before. The set asks with `trial: true`.
6. **The result is kept** in `evals/homework/result.json`: date, models, score of each page. The change that sets the switch to "1" has to carry a result that passes, and a test checks that.
7. **Run it again** when the prompt, the models or their order change.

## Considered options

- **Run it in CI on every pull request.** Rejected: it needs a model key in CI, uses the free allowance people share, and a busy free model would turn an unrelated change red.
- **Let a stronger model judge the answers.** Rejected: the results are numbers and words that code can check, and a judge has its own mistakes.
- **Ship first and watch.** Rejected: people do not report a wrong answer, they leave.

## Consequences

- The pages are typeset and then photographed by code (perspective, shadow, noise). They are not camera photos of a real workbook with handwriting. Real pages of a person are tested by hand when they give them, and never put in this public repository.
- `trial: true` is not a secret. Someone who sends it gets the unfinished mode within the usual daily limit.
- The set checks the answers of the tasks, not the text that was read. It cannot judge a reader by itself: that needs real photos with the text typed out by hand, kept private (connectors ADR 0146, G0).
- The first run is the baseline. Every later way to read a page is compared with it ([0014](0014-chat-reads-a-photo-through-the-shared-reader.md)).
- 85 % means a mistake is still possible. The page says that answers can be wrong.
