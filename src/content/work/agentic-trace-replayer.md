---
title: "Agentic trace replayer"
summary: "Multi-step agents fail in ways you cannot reproduce. We built an event-sourced harness that records every span and replays it byte for byte."
problem: "A failing agent run could not be reproduced, so bugs were argued about instead of fixed."
stack: ["TypeScript", "Postgres", "OpenTelemetry", "Vitest", "GitHub Actions"]
pattern: "Event-sourced replay harness"
status: "internal"
order: 7
takeaway: "Every span of an agent run is event-sourced so any failure can be replayed byte for byte with tool calls stubbed from the recording. A CI harness asserts on trajectories, turning agent bugs from debates into regressions."
---

## The operational problem

An agent that plans, calls tools and calls a model again is a distributed system with a random number generator in the middle. When a run went wrong, we had a log line, a vague screenshot and no way to run the same thing twice. Model outputs drift between calls, tool responses change with the world, and timestamps leak into prompts. Every bug report turned into a debate about whether the bug still existed.

We wanted the same guarantees a database gives: every state change written down, in order, and reconstructable later. That meant treating an agent run as an event log, not as a function call.

## System architecture

The recorder wraps the agent loop and emits one event per span. Prompts, model calls, tool calls and their results are appended to a Postgres table keyed by run id and sequence number. Nothing in the agent code knows it is being recorded.

| Component | Responsibility |
| --- | --- |
| Span recorder | Intercepts model and tool calls, appends an ordered event with inputs, outputs and a content hash |
| Event store | Postgres table, append-only, one row per span, indexed by run id and sequence |
| Tool stub layer | On replay, serves recorded tool responses by matching the call's content hash instead of hitting the real tool |
| Replay engine | Re-runs the agent loop with the model and tool layers swapped for recorded responses |
| Snapshot forker | Materialises agent state at any sequence number so a new run can branch from that point |
| CI harness | Loads a corpus of recorded runs, replays each, and asserts on the trajectory |

Replay is deterministic because every non-deterministic input is served from the log. The model layer returns the recorded completion for a given prompt hash; the tool layer returns the recorded result for a given call hash; the clock returns the recorded timestamp. If the agent code has not changed, the replayed trajectory is byte-identical to the original.

Forking lets us ask a different question: what would this agent have done from step seven if the planner prompt were different? The forker rebuilds state up to that sequence, then hands control to a live model for the remaining steps while tools stay stubbed.

## Three key engineering trade-offs

1. **Hash matching over positional matching.** We stub tool calls by content hash, not by call order. This survives small reorderings in the agent loop, but it means a prompt change that alters a tool argument produces a cache miss. We chose explicit misses over silently serving the wrong response.
2. **Full payloads over diffs.** Each event stores the complete input and output. Storage grows faster than a diff-based log would, but replay needs no reconstruction logic and a single row is enough to understand a span in isolation.
3. **Trajectory assertions over output assertions.** The CI harness asserts on the sequence of tool calls and their arguments, not only on the final answer. This catches regressions where the answer is still right but the agent took a worse path. The cost is more brittle tests when a trajectory change is intentional, so the harness supports re-recording a run with one command.

## Evaluation and observability

Every event also carries an OpenTelemetry span id, so a recorded run and its replay appear side by side in the same trace viewer. A replay that diverges from its recording is flagged at the first differing span with both payloads attached.

The CI job runs on every pull request. It replays the recorded corpus with the new agent code, reports which trajectories changed, and fails if any assertion breaks. Developers see which step diverged and why, not just a red build.

## What we learned

Determinism is a property you design in, not one you add later. The agent loop had to expose a clock, a model client and a tool client as injectable dependencies before any of this worked. Once it did, debugging changed from reading logs to stepping through a run like a debugger, and the recorded corpus became the regression suite we never had time to write by hand.
