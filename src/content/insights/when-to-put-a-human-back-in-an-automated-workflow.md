---
title: "When to put a human back in an automated workflow"
summary: "Full automation is a decision about the cost and reversibility of a wrong action, not about how accurate the model is."
date: "2026-12-02"
readMinutes: 7
tags: ["Automation", "Human-in-the-loop"]
service: "workflow-automation"
work: "fintech-document-extraction-audit-trail"
takeaway: "Full automation is a decision about the cost and reversibility of a wrong action, not about model accuracy. Confidence thresholds set from labelled samples, review queues and corrections used as evaluation data let automation earn autonomy per category."
---

Teams ask us whether a model is accurate enough to automate a workflow. That is the wrong question. The right one is what happens when it is wrong, and whether anyone can undo it. Accuracy sets the review workload; the cost of a wrong action sets whether a human is in the loop at all.

## Three places a human belongs

Not every step needs a person. In our experience exactly three kinds of step do.

1. **Before an irreversible action.** Sending money, deleting a record, emailing a customer, filing with a regulator. The model proposes, a person approves. The approval can be fast, but it exists.
2. **On low-confidence extractions.** A field the model is unsure about goes to a reviewer with the evidence beside it. High-confidence fields pass through untouched.
3. **On exceptions the system cannot classify.** Every workflow has inputs that fit no category. Routing them to a named owner, rather than to a default bucket, is what keeps the queue honest.

Everything else is a candidate for full automation, and the candidates expand over time as the system proves itself.

## A decision matrix, not a vibe

We write the decision down per action type before building anything. Two questions: how expensive is a wrong action, and can it be reversed cheaply.

| Cost of a wrong action | Reversible | Policy |
| --- | --- | --- |
| Low | Yes | Automate, sample 2% for audit |
| Low | No | Automate above a high confidence threshold, review the rest |
| High | Yes | Automate, notify, allow one-click undo |
| High | No | Always review before the action |

Drafting a reply to a review is low cost and reversible, so it can run on its own with a sample audit. Posting that reply publicly under the brand is a different action, which is why in [the multi-outlet operations brief](/work/multi-outlet-operations-brief) drafts are generated automatically and a person presses send.

## Set thresholds from data, not from a round number

A confidence threshold of 0.9 is a guess dressed as a decision. The honest way is to label a sample of real inputs, run the model, and look at the error rate per confidence band. Then pick the threshold where the error rate drops below what the business will tolerate for that action type.

```yaml
# routing policy, derived from a 400-document labelled sample
fields:
  invoice_total:
    auto_accept_above: 0.94   # observed error rate below 0.5% in this band
    review_between: [0.70, 0.94]
    reject_below: 0.70        # send the whole document to a reviewer
  counterparty_name:
    auto_accept_above: 0.98   # names are cheap to get wrong, expensive to fix
    review_between: [0.60, 0.98]
    reject_below: 0.60
```

Thresholds differ by field because consequences differ by field. We re-derive them whenever the model, the prompt or the input mix changes, and the labelled sample becomes the regression set that guards those changes.

## The review queue is a product

Most review queues are an afterthought: a table of rows with a link. Slow reviewers mean the automation delivers nothing, so the queue is designed like any other interface.

- Order by business urgency, not arrival time, so a stuck payment is seen before a routine form.
- Batch similar items so a reviewer stays in one context for twenty items instead of switching every time.
- Show the evidence next to the decision: the source region on the page, the matched record, the model's reasoning.
- Make the correct action one click, and the correction itself a structured edit, not a free-text note.

In [the document extraction system we built](/work/fintech-document-extraction-audit-trail), every field in the queue is linked to its source region on the page. Reviewers verify in seconds, and each correction is written to the audit trail with who, when and what changed.

## Corrections are the most valuable data you have

Every human correction is a labelled example that the system got wrong on real input. Treat it as two things at once.

First, as evaluation data. Add it to the regression set so the same mistake is caught before the next release. Second, as training data, once enough corrections accumulate for a category. A classifier fine-tuned on a few thousand reviewer corrections often beats the general model on that one narrow task, at a fraction of the latency and cost.

This is the loop that lets automation earn autonomy. A category that has run for a month with a review rate under the tolerance moves from review to sample audit. A category that keeps producing corrections stays under review, and the corrections tell you what to fix.

## Silent wrong is worse than slow right

The failure that destroys trust in automation is not the obvious error. It is the plausible, well-formatted, wrong output that nobody checks because the system seemed fine. A slow answer that is right costs a reviewer-minute. A fast answer that is wrong costs the error, the discovery, the cleanup and the credibility of every answer that follows.

So we price it. A reviewer-minute has a known cost; a wrong action has a cost you can estimate per category. Where the error cost exceeds the review cost by a wide margin, the human stays. Where it does not, the automation runs, and the audit sample tells you whether that was right.

## Where this leaves the build

Design the policy table first, derive the thresholds from a labelled sample, build the queue as a real interface, and feed corrections back into evaluation and training. The model is the easy part. This is the shape of most [workflow automation](/services#workflow-automation) we take on, and it is why we start with the cost of being wrong rather than the model that is fashionable this month.
