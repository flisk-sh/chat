# Dogfood report: GEL endowment tool (2026-12-21)

**Target:** the `endowment` guard, command and rollout in flisk-sh/gel, run in CI and on clones of chat, grow and founder.
**Evidence:** CI run logs and command output, not screenshots: the tool has no web page.

## Test data

| Site | Daily visitors, 30 days (Flisk Analytics) | `owned` events | Sends the event | Analytics key in repo secrets |
| --- | --- | --- | --- | --- |
| chat.flisk.si | 138 | 0 (shipped today) | yes | yes |
| grow.flisk.si | 24 | 0 | no | no |
| founder.flisk.si | 14 | 0 | no | no |

## Issues

### ISSUE-001 (high): the rollout would raise no pull request for 30 days

Ensure endowment waited until the site had sent `owned` for the whole measured window.
Evidence: `lib/endowment-rollout.mjs`, "has not sent the "owned" event for 30 days yet"; run 50789844993.
Fix: gel#405 opens the pull request when the repo is ready and sets `judge_after` one window ahead.

### ISSUE-002 (high): grow and founder cannot be measured in CI

Neither repo has an analytics key secret, and neither sends an `owned` event.
Evidence: `gh secret list` is empty for both; `git grep` finds no `flisk('owned')`.
Status: open. Needs a decision on how CI gets read access.

### ISSUE-003 (high): GEL's own count failed both times it ran in CI

GitHub code search answered 429 to the first request: wait 31 s, then 170 s.
Evidence: runs 50777354220 and 50789524302. Nothing was written, so no false zero.
Fix: gel#397 (wait and retry), gel#405 (waits up to 10 minutes a run).

### ISSUE-004 (medium): zero events reads as a product failure

On grow, which never sends the event: "0 of 24 visitors (0%) got something of their own: give them the thing earlier".
Evidence: `gel run` on a grow clone.
Fix: gel#405, the message now says to check the site sends the event first.

### ISSUE-005 (medium): `--write` ignores `--root`

`gel endowment --root <clone> --write docs/endowment.json` wrote into the folder gel was started from.
Evidence: the file appeared in the chat checkout, not the clone. It was removed.
Fix: gel#405.

### ISSUE-006 (low): adding the key by hand turns a block-mode repo red

With no guard level set, a missing first result blocks (`exit 1` on all three clones).
The rollout job and `gel init` both set `report`. Left as is: other measured guards behave the same.

## What worked

- The pin bump job, the merge job and the rollout's waiting reasons behaved as described.
- A repo under 20 visitors is not judged (founder: "too few visitors to judge").
- The old gel pin ignores the new key, so adding it early does not break CI.

## Result of the end-to-end run

The run was stopped before it opened a pull request: the analytics design was dropped for a simpler one, a logged-out
visit of the landing page (flisk-sh/gel#411, ADR 0012). ISSUE-001, ISSUE-002 and ISSUE-004 do not apply to it, and
ISSUE-003's count is removed by it.

First visit with the new command (2026-12-21): chat kept, grow kept, founder has nothing to type into.
