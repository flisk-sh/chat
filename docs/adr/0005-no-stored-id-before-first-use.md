---
status: accepted
---
# No stored id before first use, and a task's words stay out of alerts

Follows [gel ADR 0020](https://github.com/flisk-sh/gel/blob/main/docs/adr/0020-every-site-meets-one-legal-baseline.md) (rules 3, 5, 6 and 7). This is an engineering reading of those rules, not legal advice, and a lawyer has not reviewed it.

## Context

On 2026-12-22 a signed-out `GET /` set `__Host-chat_sess` (an anonymous id, 90 days) and `chat_theme` (a year) before the visitor did anything. Chat also posted up to 300 characters of a failed task, and part of its answer, into a Discord channel. Eight of the sixteen tables had no end date, and the privacy page said "Not found in the code" about what is stored.

## Decision

1. **No id before first use.** Opening a page sets no cookie and stores nothing. A guest's id (`anon-` and 16 hex digits, 90 days) is made by the first request that needs it: a task (`/api/run`, also the browser-computer WebSocket), the talk, a transcription, "Keep this page", a connector call, or a UI tool (`GUEST_FIRST_USE` in `src/index.js`). The cookie is on that request's own response, so the first task needs no second request. A request that is refused (status 400 or more) leaves no cookie. The page is given the placeholder login `anon-pending`, which is not an id and reaches no table.
2. **The look is stored when it is picked.** `chat_theme` is written by the classic page's look switch only. A look arriving in a link (`?flisk_theme=`) or the shared `flisk_theme` cookie is shown, not stored.
3. **Alerts carry no words of the task.** A Discord alert has the reason (the label before any detail), counts, and the run number from `task_runs`. The task, the answer, a file name or an error text never leave. The detail is read with `GET /api/admin/runs?id=<run>` and the admin key, for as long as the row lives (90 days).
4. **Every table has an end date or a stated reason.** `cleanExpired` now also deletes `limits` (2 days), `run_done` (14 days), `github_tokens` (30 days) and what a person saved on purpose (`ai_settings`, `linear_tokens`, `connector_grants`, `auto_repos`) a year after it was last saved. A page the person keeps has no end date for a signed-in person: they chose it, and they can stop. PRIVACY.md gives each table's rule, and a test fails when a table is missing from it.
5. **A person can delete everything.** `POST /account/delete` (Settings, Profile, "Delete my data"; a guest too) stops their computers and deletes their rows in every table in `PERSONAL_TABLES` (`src/forget.js`), then clears the cookies. A test reads `schema.sql` and fails when a table with a `login` column is not on the list. Chats in the person's own browser are not touched: the browser's site data is theirs to clear.
6. **AI says it is AI.** The start screen and the voice talk show one line, translated like the rest of the page: "You are talking to an AI, not a person. Its answers can be wrong, so check what matters."
7. **What an AI made is marked.** A picture it draws (JPEG, PNG) and a video (MP4) get XMP metadata with the IPTC digital source type `trainedAlgorithmicMedia`, written in `src/ai-mark.js` when the file is made or saved. This is plain metadata; it is lost by a screenshot or a re-save. Not done: **C2PA** (needs a signing certificate and a manifest library that do not fit this Worker or our key handling, and a signed claim is more than "made by an AI"), **WebP** pictures (an XMP chunk needs the extended RIFF header), and **audio**, which only carries the `x-ai-generated: true` response header. Each is a follow-up, not a claim.
8. **PRIVACY.md is written by hand,** without the `gel:privacy` marker, and is served at `/privacy` (and as the file at `/PRIVACY.md`) from the same text, embedded at build time. The chat page links to it.

## Considered options

- **Keep the id on the home page and add a banner.** Rejected by ADR 0020 rule 3.
- **Mint the id with a separate `POST /api/start` before the first task.** Rejected: one more request for every guest and a second place that can fail, when the task's own response can carry the cookie.
- **Keep the first 300 characters in Discord, but redacted.** Rejected: a redactor cannot know what a person meant to keep private; sending nothing can.
- **Delete by hand on request only.** Rejected: ADR 0020 rule 5 asks that a person can do it, and an issue to a maintainer is slower than a button.

## Consequences

- A guest who never starts a task has no id, no cookie and no rows.
- A visit to `/privacy` or the home page costs the same one request as before; no request was added to a page load.
- A new table must be named in PRIVACY.md, in `the end dates in `cleanExpired` or in the page's own rule, and in `PERSONAL_TABLES` when it has a `login` column; the tests say which is missing.
- The pages keep loading fonts from Google until the GEL fonts change lands; PRIVACY.md says so.
