---
title: "What an AI feature costs your platform team"
summary: "An LLM call is a slow, expensive, non-deterministic dependency. Most of the engineering cost of an AI feature lands on the platform, not the prompt."
date: "2026-11-26"
readMinutes: 6
tags: ["Platform", "Architecture"]
service: "platform-engineering"
work: "llm-feature-evaluation-harness"
takeaway: "An LLM call is a slow, expensive, non-deterministic dependency, so most of an AI feature's engineering cost lands on the platform: queues, timeouts, fallbacks, cost ceilings and traces that join model calls to business transactions. Someone must own that boundary."
---

The prompt is the cheap part. The demo takes a week; the next six months go to the platform: timeouts, queues, cost controls, tracing, and the question of who gets paged when the model vendor has a bad afternoon. An LLM call is a dependency with three properties your platform was never designed around. It is slow, measured in seconds. It is expensive, metered per token. And it is non-deterministic, so the same input does not reliably produce the same output. Each one breaks an assumption somewhere in your request path.

## What changes when a model call is in the request path

| Platform concern | Before | With an LLM in the path | What to build |
| --- | --- | --- | --- |
| Latency budget | p99 under 300 ms | First token in 1 to 3 s, completion in 5 to 30 s | Streaming, progressive UI, per-feature budgets |
| Failure handling | Retry on 5xx | Timeouts, rate limits, partial output, refusals | Typed failure modes, fallbacks, circuit breakers |
| Cost | Fixed per request | Variable per token, model and retry | Metering, per-feature ceilings, routing |
| Idempotency | Safe to retry a GET | A retried generation differs and bills twice | Idempotency keys, results cached by key |
| Observability | Request logs | Transaction and model call live in different systems | Traces joining both, with tokens and cost as attributes |
| Correctness | Unit tests | Outputs drift with model and prompt versions | Evaluation suites gated in CI |

## Get the call off the request path

For anything that is not a chat turn, the model call does not belong in the synchronous request. Summaries, classifications, extraction and drafts go to a queue, processed by workers that retry, rate-limit and back off without a user holding a connection open.

The job shape matters more than the queue. Every job carries an idempotency key derived from its inputs, so a retry returns the stored result instead of calling the model again for a different answer at a second cost.

```ts
type GenerationJob = {
  key: string;            // sha256(feature, inputHash, promptVersion, model)
  feature: "invoice-extract";
  promptVersion: "2026-11-04";
  model: "primary" | "fallback";
  budget: { maxTokens: 2000; maxCostUsd: 0.04; timeoutMs: 20000 };
  attempt: number;        // max 3, then dead-letter with the last error
};
```

Chat and copilots stay on the request path, and there the rule is to stream. The user sees the first token in about a second and the platform stops holding a worker for the whole generation. Streaming changes your HTTP layer, proxies and error handling, because a failure after the first byte cannot become a 500.

## Timeouts, retries and fallbacks are configuration, not code

Every model call needs a timeout, a retry policy and a fallback, held in one place per feature rather than scattered across call sites. A fallback is a decision: a smaller model, a cached answer, a rules-based default, or an honest "unavailable" state. Retrying a slow call with the same timeout turns a 20 second outage into a 60 second one, so we set retry budgets per request and open a circuit per feature per vendor.

## Cost ceilings and metering

Token spend scales with user behaviour, not traffic. A feature that accepts pasted documents will, within a week, meet the user who pastes a 400-page one. Meter tokens, model and cost per request and per tenant, then set ceilings that degrade gracefully: truncate or refuse over the per-request limit, route to a cheaper model over the daily tenant limit. Ceilings are a product decision, so expose them as configuration the product team can see.

## Caching helps until it lies

Exact caching on the idempotency key is always safe and removes most duplicate spend. Semantic caching, returning a stored answer for a question that embeds close to a previous one, is where teams get burned. It is safe for stable reference content and unsafe wherever the answer depends on the user, their permissions, or data that changed since the cache was written. We make it a per-feature opt-in with a short TTL and a tenant boundary, never a global layer.

## Tracing the call back to the transaction

A model call traced on its own tells you latency and tokens. Traced inside the business transaction, it tells you that invoice 4471 was extracted with prompt version 2026-11-04 on the fallback model after one timeout, at a cost of four cents. The second is what you need in an incident and in a cost review. Carry feature, prompt version, model, tokens, cost, cache hit and fallback path as span attributes. Log prompts and completions only with retention and PII redaction decided up front, because they will contain customer data.

## Evaluation belongs in CI

Prompt edits and model bumps are deploys, and they regress features in ways unit tests never see. The platform owns the harness that replays recorded inputs through the current prompt and model, scores the outputs and blocks the merge when scores drop. We described one such system in our [evaluation harness case study](/work/llm-feature-evaluation-harness); it is the only reliable defence against a quiet degradation shipped on a Friday.

## The costs nobody budgets for

Vendor rate limits arrive as 429s at your busiest hour. Prompts need versioning, review and rollback like any artefact. Model deprecations force migrations on the vendor's schedule. Logs full of completions become a retention and access-control problem. None of these appear in the feature estimate; all of them land on whoever owns the platform.

## Who owns the model boundary

Someone has to, explicitly. The boundary between your platform and the model vendor is where latency, cost, reliability and correctness converge, and it needs an owner with the authority to set ceilings and block deploys. In a small team that is one senior engineer with the pager; in a larger one, a small platform group with a shared client library, config and dashboards. This boundary is exactly what our [product and platform engineering](/services#platform-engineering) work takes on, and the first deliverable is always the same: the model call behind one interface, with timeouts, budgets, tracing and evaluation built in, so every feature after the first gets cheaper to ship instead of more expensive.
