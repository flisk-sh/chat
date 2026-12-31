---
status: accepted
---
# Reading a picture goes through inference

Second call to move under [ADR 0025](0025-ai-moves-to-inference-one-row-at-a-time.md).

## Decision

Chat asks inference over the `SEE` service binding, with no key (flisk-inference ADR 0014). The models and prompts are the same as before; no separate comparison of ten pictures was run. 200 neurons of chat's share move to inference (900 becomes 700). The direct call stays as the backup.
