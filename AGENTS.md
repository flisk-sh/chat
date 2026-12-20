# flisk-sh/chat

chat.flisk.si: a Cloudflare Worker (bun). Run the tests with `bun test`.

## Agent skills

### Issue tracker

Issues live in GitHub Issues for `flisk-sh/chat` (use the `gh` CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Cloudflare deploy token

`CLOUDFLARE_API_TOKEN` is managed by `flisk-sh/secrets`. Never create or paste one, and never ask for one in a chat or issue. To turn on rotation for this repository, or to change its permissions, follow https://github.com/flisk-sh/secrets/blob/main/AGENTS.md.

## Pull requests merge themselves

Do not ask a person to merge a `claude/*` pull request. The `Merge green agent PRs` job in [flisk-sh/gel](https://github.com/flisk-sh/gel/blob/main/AGENTS.md) merges it once every check passes, and the merge deploys. If it needs a person's decision, open it as a draft.
