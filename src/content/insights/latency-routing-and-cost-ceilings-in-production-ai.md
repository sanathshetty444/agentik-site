---
title: "Latency, routing and cost ceilings in production AI"
summary: "One model for every request is the expensive default. Route by task class, cascade small to large, cache what repeats and give every request a budget."
date: "2026-10-21"
readMinutes: 4
tags: ["Infrastructure", "Cost"]
service: "ai-infrastructure"
work: "grounded-spec-agent"
takeaway: "Route each request to the cheapest model class that passes the evaluation set, cascade upward on failure, and enforce per-request cost ceilings and timeouts. Streaming and caching buy perceived latency; per-feature observability keeps spend honest."
---

Most AI features start with one model, the largest one that passed the demo, called for every request. It is the right way to start and the wrong way to ship. Within a few months the bill is dominated by requests that a smaller model would have handled, p95 latency is set by the slowest provider, and nobody can say what a single feature costs per user.

The fix is not a cheaper model. It is a routing layer with a budget.

## Classify the request before you pick a model

Requests are not uniform. Classification, extraction, short rewrites and intent detection are cheap and tolerant of small models. Long-form synthesis, multi-step reasoning and anything with legal or financial consequence are not. We classify every request into a task class first, with a rule or a very small model, and route from there.

| Task class | Model tier | Latency target | Cost ceiling per request |
| --- | --- | --- | --- |
| Intent and classification | Small, hosted or local | 150 ms | 0.0005 USD |
| Extraction and rewrites | Small to mid | 800 ms | 0.004 USD |
| Grounded question answering | Mid | 2.5 s to first token | 0.02 USD |
| Long-form synthesis and planning | Large | 4 s to first token | 0.15 USD |
| High-consequence actions | Large, with verification pass | 6 s | 0.30 USD |

The ceilings are illustrative, and yours will differ, but the shape holds. The point of writing them down is that they become assertions in the router rather than wishes in a planning document.

## Cascade when the small model is unsure

Routing by class still sends some easy requests to large models and some hard ones to small models. Cascading fixes the second case: the small model answers first, a cheap check decides whether the answer is good enough, and only failures escalate. The check can be a confidence score, a schema validation, a retrieval overlap test or a short verifier prompt.

```typescript
async function cascade(req: Request): Promise<Answer> {
  const small = await call("small", req, { timeoutMs: 1200 });
  if (small.ok && passesChecks(small, req)) return small;

  const large = await call("large", req, {
    timeoutMs: 8000,
    budgetUsd: req.ceilingUsd - small.costUsd,
  });
  return large.ok ? large : fallback(req, [small, large]);
}
```

In the [AI authoring agent](/work/grounded-spec-agent) we route planning and verification to different model tiers and cascade drafting, which is where most of the tokens are. The routing decision is logged on every request so the split can be tuned from data rather than intuition.

## Perceived latency is what users feel

Time to first token matters more than total time for anything a person reads. Streaming the response, rendering the plan before the draft, and showing retrieval results while the model thinks all reduce perceived latency without changing the model. We set targets for time to first token and for time to usable output separately, and we measure both from the browser, not the server.

For non-interactive work such as batch extraction, latency targets relax and cost ceilings tighten. The router should know which mode it is in.

## Cache the two things that repeat

Prompt caching reuses the processed prefix of a long system prompt or document across requests; most providers now expose it, and for retrieval-heavy workloads it cuts both cost and latency on every call that shares context. Semantic caching stores previous answers keyed by an embedding of the question and serves near-duplicates without a model call. It is powerful and dangerous: a stale or permissioned answer served from cache is a correctness bug, so entries carry the ACL and the source version they were built from and are invalidated with the index.

## Timeouts, fallbacks and the budget as a contract

Every model call has a timeout and a fallback. The fallback is usually a smaller model, sometimes a cached answer, occasionally an honest "try again" message. What it is never is an unbounded retry. A per-request budget in both milliseconds and currency is passed down the call stack, decremented by each call, and enforced by the router. When it runs out, the request returns the best answer so far with a flag the product can act on.

## Observe cost per feature, not per provider

The provider invoice tells you what the company spent. It cannot tell you which feature spent it. We tag every request with feature, tenant, task class and model, and emit cost, tokens and latency as metrics alongside the trace. The dashboards that matter are cost per feature per day, p95 time to first token per task class, cascade escalation rate, and cache hit rate. Each one has an owner and an alert.

## What this buys you

A routing layer with budgets turns model choice from a one-time decision into a tunable system. New models slot into a tier. Costs are predictable per feature. Latency targets are enforced rather than hoped for. Building that layer is part of what we do under [AI infrastructure and knowledge systems](/services#ai-infrastructure), and it is usually the second thing a team needs after the first feature proves useful.
