---
status: accepted
---
# Drawn photos and the classifiers go through inference

Third and fourth calls to move under [ADR 0025](0025-ai-moves-to-inference-one-row-at-a-time.md).

## Decision

Chat asks inference over the `DRAW` and `JUDGE` service bindings, with no key (flisk-inference ADR 0015). The models and inputs are the same as before; no separate comparison of ten examples was run. 100 neurons of chat's share move to inference (700 becomes 600). The direct calls stay as the backup. Both calls are in one change because they share one inference change and one share step.
