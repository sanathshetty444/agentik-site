---
title: "Grounded technical specification agent"
summary: "Long-form writing from a model is fluent and often wrong. We built a pipeline where every sentence links to a source and a person approves."
problem: "Model-written documentation read well but could not be trusted, so every draft was rewritten by hand."
stack: ["TypeScript", "Node.js", "Postgres + pgvector", "Server-sent events", "Multi-model routing"]
pattern: "Planner, grounded drafter, verifier, human gate"
status: "internal"
order: 8
takeaway: "A planner assigns sources per section, a drafter streams across models, and a verifier links every sentence to a citation span before a human editorial gate. Unsupported claims trigger a redraft, not a publish."
---

## The operational problem

Asking a model to write a long technical document from a pile of sources produces something that reads well and cannot be checked. Claims arrive without provenance, sections drift from the material, and the reviewer ends up reading every source anyway to find out what was invented. The output looked finished, which made the problem worse: nobody wanted to be the person who rewrote it.

We needed writing that carried its evidence with it. Each sentence should point at the span of source text that supports it, and a human should be the last gate before anything is published.

## System architecture

The pipeline runs in four stages, each with a narrow contract. Stages talk through a Postgres job table, so a failure in one stage never loses the work of the previous one.

| Component | Responsibility |
| --- | --- |
| Corpus ingester | Splits source documents into addressable spans with stable ids, embeds them, and stores them with page and offset metadata |
| Planner | Produces an outline where every section lists the source span ids it is allowed to draw from |
| Grounded drafter | Writes one section at a time, streaming tokens over server-sent events, with only the assigned spans in context |
| Model router | Picks the model per section type: a smaller model for reference tables and glossaries, a larger one for narrative and argument |
| Claim verifier | Splits the draft into sentences, retrieves the best matching span for each, and records a citation or an unsupported flag |
| Editorial gate | Presents the draft with inline citations and flags; a person approves, edits or sends a section back to the drafter |

The drafter never sees the whole corpus. The planner's per-section assignment is the only route from source to sentence, which keeps the context small and makes every section auditable in isolation. Streaming is per section, so an editor can start reading the introduction while the appendix is still being written.

The verifier is a separate pass with a separate prompt. It does not trust the drafter's own citations; it re-derives them from the sentence and the assigned spans, then compares. A sentence whose best span scores below a threshold is flagged, not deleted.

## Three key engineering trade-offs

1. **Sentence-level citations over paragraph-level ones.** Linking each sentence to a span costs one retrieval per sentence and makes the verifier the slowest stage. Paragraph citations would be cheaper and would hide exactly the invented sentence the editor needs to find.
2. **Routing by section type over one large model everywhere.** A reference table does not need the model that writes a good argument. Routing cut cost and latency on structured sections, at the price of a routing table that has to be maintained as the document taxonomy grows.
3. **A hard human gate over automatic publish.** Nothing leaves the system without an approval click. This keeps the pipeline from ever being fully autonomous, which was the point: the system's job is to make review fast, not to remove it.

## Evaluation and observability

Every section carries its model, prompt version, assigned span ids and verifier scores. We keep a fixed evaluation set of source bundles with hand-written reference outlines and hand-checked citations. On each prompt change, the pipeline runs the set and reports outline agreement, the share of sentences with a supported citation, and the number of flags an editor would have to resolve.

Streaming is traced end to end, so a stalled section shows which model call is waiting and how long the editor has been looking at a spinner.

## What we learned

The verifier mattered more than the drafter. Once editors trusted the flags, review time moved from reading everything to reading what was marked. Keeping the drafter blind to the full corpus felt limiting at first and turned out to be the main reason the citations held up.
