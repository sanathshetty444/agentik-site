---
title: "Evaluating tool-calling agents before deploy"
summary: "Agents fail at the trajectory level, not the message level. Record tool calls, replay them deterministically and assert on arguments and order in CI."
date: "2026-11-04"
readMinutes: 4
tags: ["Agents", "Evaluation"]
service: "product-engineering"
work: "agentic-trace-replayer"
takeaway: "Agents must be evaluated at the trajectory level, with recorded tool stubs and deterministic replay, not by eyeballing final answers. Assertions on tool arguments and ordering belong in CI before any deploy."
---

A chatbot has one output to check. A tool-calling agent has a sequence: which tools it called, in what order, with what arguments, what it did with the results, and whether it stopped. The final message can look correct while the agent cancelled the wrong order on the way there. Evaluating only the last message is how these bugs reach production.

We evaluate agents at the trajectory level, and we make trajectories reproducible before we try to score them.

## Record the tools, then replay without them

Every tool the agent can call is wrapped so that, in record mode, the call and its result are written to a trace. In replay mode, the wrapper returns the recorded result for a matching call and raises if the agent asks for something that was not recorded. The agent code does not change between modes.

```typescript
type ToolCall = { name: string; args: Record<string, unknown> };

function replayTool(trace: ToolCall[], results: Map<string, unknown>) {
  let cursor = 0;
  return async (call: ToolCall) => {
    const expected = trace[cursor++];
    const matches = expected ? expected.name === call.name : false;
    if (matches === false) {
      throw new ReplayDivergence(cursor, expected, call);
    }
    return results.get(JSON.stringify(expected));
  };
}
```

Replay gives you two things. Tests run in milliseconds against a frozen external world, so CI can afford hundreds of them. And divergence is detected at the exact step where the agent did something different, which is a far better error than a diff of two final answers.

Model output still has randomness, so replay also pins the model: the same prompt returns the recorded completion. A prompt or model change invalidates the recording on purpose, and that is the signal to re-record and review. This is the mechanism behind the [agentic trace replayer](/work/agentic-trace-replayer), and it is the first thing we build on any agent project.

## Assert on the trajectory, not the prose

Once trajectories are deterministic, assertions become ordinary unit tests. The ones that catch real bugs are about tools and arguments, not wording.

| Assertion | Example | What it catches |
| --- | --- | --- |
| Required call present | `verify_order` called before `cancel_order` | Agent skips a safety step |
| Forbidden call absent | No `send_email` when the user asked a question | Over-eager side effects |
| Argument shape | `cancel_order.order_id` matches the user's order | Hallucinated or stale identifiers |
| Ordering | Retrieval before answer, not after | Agent answers from memory then "checks" |
| Termination | Fewer than 8 steps, ends with a final message | Loops and stalls |
| Grounding | Final answer cites a tool result that contains the claim | Confident fabrication |

Each assertion is a few lines of code and runs on every pull request. A failing assertion names the step, the expected call and the actual call.

## Build a failure taxonomy from real traces

Before writing tests, we read production or pilot traces and sort the failures. The categories repeat across projects: wrong tool, right tool with wrong arguments, missing precondition, unnecessary call, premature answer, infinite retry, and misread tool error. Each category becomes a test family, and each real failure becomes a recorded regression case. The suite grows from incidents, which is what keeps it honest.

## When an LLM judge helps and when it does not

A model-as-judge is useful for properties that have no exact check: tone, whether the summary covered the main points, whether the refusal was polite. It is a poor substitute for structural checks. Asking a judge "did the agent verify before cancelling" is slower, more expensive and less reliable than reading the trace and checking the call order.

Our rule: structural properties get code assertions, qualitative properties get a judge with a rubric and a held-out set of human labels to calibrate against, and nothing ships on judge scores alone. The judge's own prompt is versioned and evaluated like any other.

## Wire it into CI as a gate

The suite runs on every pull request in three tiers so it stays fast enough to be respected.

```yaml
agent-eval:
  steps:
    - run: npm test -- --tier=structural     # replay, assertions, under 60s
    - run: npm run eval -- --tier=sampled    # 50 live model calls, scored
    - run: npm run eval -- --tier=judge      # nightly only, full rubric
  gate:
    structural: 100% pass
    sampled: no regression vs main beyond 2 points
```

A structural failure blocks the merge. A sampled regression blocks the merge unless someone explains it in the review. The judge tier runs nightly and files issues; it never blocks on its own.

## The habit that matters

Teams that ship reliable agents treat every trace as a potential test. Recording is on by default, divergence is loud, and the regression suite is the memory of every incident. That discipline is part of how we approach [AI product engineering](/services#product-engineering): the agent is the easy part, the harness around it is the product.
