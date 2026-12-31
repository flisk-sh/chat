---
status: accepted
---
# Calls with a key chat holds go through inference

The owner: "Everything should be through inference." This covers what [ADR 0025](0025-ai-moves-to-inference-one-row-at-a-time.md) did not list: a person's own Claude, OpenAI or OpenRouter key, and chat's OpenRouter key for the free models of the backup answer.

## Decision

Chat sends these calls over the `RELAY` service binding (flisk-inference ADR 0017) with the same key and the provider's address. Inference passes the call on and keeps nothing. The keys do not change, so neither do the free daily numbers, and nothing moves between the shares. The direct call stays as the backup, so the backup answer still works when inference is down.

## Consequences

Still direct: the other backups of the backup answer (Workers AI, Vercel, Pollinations), which stay outside by ADR 0025.
