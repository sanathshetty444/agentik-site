---
title: "Multi-outlet operations brief"
summary: "A restaurant group had dashboards nobody read. We built a pipeline that turns reviews, tickets and POS data into one weekly brief per outlet."
problem: "Owners of many restaurant outlets could not tell from their data what to fix this week."
stack: ["Python", "Postgres", "Claude", "Temporal", "Metabase"]
pattern: "Classify, aggregate, brief, with HITL on customer-facing output"
status: "anonymised"
order: 5
takeaway: "Reviews, tickets and POS data from every outlet are classified and aggregated into a weekly brief that says what to fix, not what the numbers were. Anything customer-facing, such as review replies, passes a human before it leaves."
---

## The operational problem

A restaurant group with many outlets collected plenty of data: public reviews from several platforms, support tickets from its ordering app, and item-level sales from its POS system. It had dashboards for all three. The operations head still spent Monday mornings reading reviews by hand, because the dashboards told her what happened and not what to do.

The recurring questions were specific. Which outlet had a service complaint pattern this week that it did not have last week. Which menu item was being refunded more often than its sales justified. Which reviews needed a reply from a person, and which could wait.

The brief was to produce one page per outlet, every Monday, that answered those questions and drafted the replies that needed sending, with a person approving anything a customer would read.

## System architecture

The pipeline runs as a weekly workflow with per-outlet steps, so a failure in one outlet's data does not block the others.

| Component | Responsibility |
| --- | --- |
| Ingestion | Pulls reviews, tickets and POS exports per outlet; deduplicates across platforms; stores raw records with source and timestamp |
| Classifier | Labels each review and ticket with topic (service, food quality, wait time, pricing, cleanliness, app issue) and sentiment, using a fine-tuned small model with an LLM fallback for low-confidence cases |
| Aggregator | Joins labelled text with POS data per outlet and week; computes week-over-week deltas per topic and per menu item |
| Brief writer | LLM call over the aggregated numbers and a capped sample of quotes; writes the outlet page and a group summary |
| Reply drafter | Drafts replies for reviews flagged as needing a response, using the outlet's own tone guide |
| Approval queue | Area managers approve, edit or discard each drafted reply; nothing is posted without a click |

The classifier is a small fine-tuned model because it runs over every record every week. The LLM handles only the records the classifier is unsure about, plus the writing steps, which run once per outlet.

## Three key engineering trade-offs

1. **A fixed topic taxonomy over open-ended extraction.** An LLM asked "what is this review about" produces a different label every time. We agreed a taxonomy of ten topics with the operations team, labelled a sample, and fine-tuned a classifier to it. Week-over-week comparison only works when the labels are stable, and stability mattered more than nuance.

2. **Numbers from SQL, prose from the model.** The brief writer receives counts, deltas and ranked lists that the aggregator computed. It does not count anything itself. We tried letting the model summarise raw records directly in week one, and it produced confident totals that did not match the database. Separating the two meant every figure in the brief could be traced to a query.

3. **Human approval on every outbound reply, with no exceptions.** Auto-posting replies above a confidence score was tempting because the volume was high. We kept the approval step because a wrong reply to an angry customer is public and permanent. To keep the step cheap, the queue groups replies by outlet and shows the original review, the draft and a one-tap approve.

## Evaluation and observability

The classifier is evaluated on a held-out labelled set per topic, refreshed each quarter from manager corrections in the approval queue. A drop in per-topic agreement below an agreed threshold blocks the model from being promoted.

The brief writer is checked with a deterministic pass: every number in the generated text must appear in the aggregator's output for that outlet and week. A mismatch fails the run for that outlet and pages an engineer, rather than sending a wrong brief.

Each weekly run emits a trace per outlet with record counts, classifier confidence distribution, LLM token usage and the time spent in each step. The operations head sees a run status page before she sees the briefs.

## What we learned

The taxonomy conversation with the operations team was the most valuable week of the engagement. The model work after that was ordinary.

Managers used the approval queue more than the briefs at first, because it gave them something to do rather than something to read. The briefs earned their place once the week-over-week deltas started catching problems before the managers did.

We would add the number-consistency check from the first run next time. It cost an afternoon to build and it is the control that lets non-engineers trust the output.
