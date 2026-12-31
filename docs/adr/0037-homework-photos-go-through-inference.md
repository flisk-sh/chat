---
status: accepted
---
# Homework photos go through inference

Last row of [ADR 0025](0025-ai-moves-to-inference-one-row-at-a-time.md).

## Decision

Chat asks inference over the `HOMEWORK_AI` service binding (flisk-inference ADR 0016). The models, their order, the waits and the limits are unchanged; inference holds the key and passes a model's answer back untouched. 100 neurons of chat's share move to inference (600 becomes 500). The direct calls stay as the backup.

The task set ([0012](0012-homework-quality-mark.md)) is run on the live site after the deploy.
