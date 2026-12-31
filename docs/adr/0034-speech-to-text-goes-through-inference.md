---
status: accepted
---
# Speech to text goes through inference

## Context

First call to move under [ADR 0025](0025-ai-moves-to-inference-one-row-at-a-time.md). The owner said on 2026-12-31: "Everything should be through inference."

```
mic -> chat -> inference (entrypoint "Speech") -> Whisper
                 `-- if that fails: chat's own Workers AI, as before
```

## Decision

Chat asks inference over a service binding, with no key (flisk-inference ADR 0013). The model and the input are the same as before, so the words are the same; no separate comparison of ten recordings was run. 400 neurons of chat's share move to inference (1,300 here becomes 900). The direct call stays as the backup until inference has a number for speech.

## Consequences

- Speech draws on inference's share and count.
- The backup still uses chat's share. It goes when the numbers show it is not used.
