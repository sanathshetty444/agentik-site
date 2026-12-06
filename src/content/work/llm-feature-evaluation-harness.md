---
title: "LLM feature evaluation harness"
summary: "Shipping several LLM features on one platform meant every prompt change was a gamble. We built a replay harness that gates changes in CI."
problem: "Multiple LLM features shipped on one SaaS platform with no shared way to know whether a change made them worse."
stack: ["TypeScript", "Python", "Postgres", "OpenTelemetry", "GitHub Actions"]
pattern: "Replay-based eval harness with CI gates and model distillation"
status: "anonymised"
order: 6
takeaway: "A replay-based harness re-runs recorded real sessions through deterministic checks and LLM judges, and gates every prompt or model change in CI. Distilled smaller models sit behind a router on the hottest paths for latency and cost."
---

## The operational problem

A developer-tools SaaS had several LLM-backed features in production, built by different teams over a year. Each team had its own prompts, its own notion of a good output and its own way of checking it, usually a spreadsheet and a colleague.

A shared prompt edit, a model version bump or a provider outage could degrade three features at once, and the first signal was a support ticket. Cost was climbing too, because every feature called the largest model regardless of task difficulty.

We needed one way to answer two questions before merge: did this change make any feature worse, and does this feature still need the model it is using.

## System architecture

The harness records real sessions from production, replays them against a candidate configuration, scores the outputs and reports per feature. It runs on every pull request that touches a prompt, a model setting or a feature's code path.

| Component | Responsibility |
| --- | --- |
| Session recorder | Captures the inputs, tool results and model outputs of sampled production sessions as event logs, with user data redacted at capture time |
| Replay runner | Re-executes a recorded session against a candidate prompt and model, stubbing tool calls with recorded results so only the model behaviour changes |
| Scorers | Deterministic checks first (schema validity, required fields, forbidden content, latency, token cost), then LLM judges for quality dimensions the checks cannot express |
| Gate | Compares candidate scores against the baseline per feature; blocks merge on regression beyond an agreed margin |
| Distillation pipeline | Builds training sets from accepted outputs of the large model and fine-tunes a smaller model per high-volume feature |
| Router | Sends each request to the distilled model, the mid-size model or the large model based on feature, input length and a confidence signal |

Tool stubbing is what makes replay deterministic. A recorded session that called a search API replays with the recorded search result, so a score difference is attributable to the prompt or model, not to the world having changed.

## Three key engineering trade-offs

1. **Deterministic checks before LLM judges, always.** LLM judges are expensive, slow and only partly reliable. We run cheap checks first and only send outputs that pass them to a judge. Each judge is calibrated against a small human-labelled set per feature, and a judge whose agreement with humans falls below a threshold is removed from the gate until it is fixed.

2. **A per-feature regression margin instead of a global pass mark.** Features differ in how much variance is normal. A code-explanation feature tolerates wording changes; a feature that emits a config file does not. Each feature owner sets the margin for their scorers, and the gate reports in their terms. A single global threshold would have been either too strict for one team or useless for another.

3. **Distil only where volume justifies it.** Fine-tuning a smaller model per feature is work, and it has to be repeated when the task drifts. We ranked features by request volume and cost, distilled the top three, and left the rest on the shared models. The router sends a small percentage of distilled-model traffic to the large model as a shadow, so the training set keeps refreshing.

## Evaluation and observability

The harness is itself evaluated. A set of known-bad changes, including a deleted instruction, a swapped model and a broken output schema, is replayed weekly, and the gate must catch every one. A missed catch is a bug in the harness, treated with the same priority as a production incident.

Every replayed session and every production request emits a trace with feature, model, prompt version, scores and cost. Dashboards show per-feature quality and cost side by side, which makes routing decisions defensible. Judge calibration sets are refreshed from feature owners' spot checks, a few dozen labels per feature per month.

## What we learned

Recording real sessions was more valuable than any synthetic test set we wrote. Production inputs are stranger than anything a team invents, and the redaction step at capture time is what made it acceptable to keep them.

The gate changed team behaviour more than the scores did. Once a prompt edit could fail a pull request, people started writing down what good looked like for their feature, which was the thing we had been unable to get them to do by asking.

We would build the router earlier. Cost dropped from the structure of the system, not from any single model choice, and the structure only became visible once every request carried a feature label and a cost.
