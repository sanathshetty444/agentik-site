---
title: "Solar proposal generation"
summary: "Sizing a rooftop system by hand took a sales engineer hours per lead. We built a pipeline where the maths is deterministic and the model only writes."
problem: "Every solar proposal needed an engineer to measure the roof, run tariff maths and write it up by hand."
stack: ["Python", "PyTorch", "Postgres", "Claude", "FastAPI"]
pattern: "Deterministic calculation core with LLM drafting"
status: "anonymised"
order: 4
takeaway: "All sizing and tariff arithmetic lives in a deterministic rules engine the LLM never touches; the model only drafts the narrative from computed numbers. A person approves every proposal before it is sent."
---

## The operational problem

A residential solar installer received leads faster than its sales engineers could turn them into proposals. Each proposal meant tracing the usable roof area from satellite imagery, pulling twelve months of consumption from a utility bill, applying the tariff and net-metering rules for that state, and writing a document the homeowner could understand.

The tariff rules were the hard part. They differed by state, by connection type and by sanctioned load, and they changed several times a year. An engineer who got one wrong produced a proposal that overpromised savings.

The brief was to cut the engineer's involvement to a review step without letting a language model near the numbers.

## System architecture

We split the system into a vision stage, a deterministic calculation core and a drafting stage. The model that writes the proposal never sees a raw input; it only sees numbers the core has already computed.

| Component | Responsibility |
| --- | --- |
| Roof segmentation | Fine-tuned segmentation model over satellite tiles; outputs usable polygons, pitch class and shading mask |
| Bill parser | Structured extraction of monthly units, sanctioned load and tariff category from uploaded bills, with field-level confidence |
| Tariff rule store | Versioned rules per state and connection type, stored as data with effective dates, not as code |
| Calculation core | Pure functions: panel layout, system size, generation estimate, payback. Same input, same output, every time |
| Proposal drafter | LLM call with a fixed schema of computed values; writes the narrative and assumptions section only |
| Review queue | Engineer sees imagery, polygons, every computed number and the draft; approves, edits or rejects before send |

The calculation core is a library with no network access. The drafter receives a JSON object of computed values and a list of the rule versions used. If a number appears in the draft that is not in that object, a post-check rejects the draft.

## Three key engineering trade-offs

1. **Rules as data, not prompts.** The obvious shortcut was to describe tariff rules in the system prompt and let the model apply them. We refused this early. Rules live in a versioned table with effective-from dates, and the core applies them in code. When a state changes its net-metering policy, an operator edits a row, and every proposal after that date uses the new version. The model never reasons about tariffs.

2. **A segmentation model we could retrain, over a general vision model we could not.** A hosted multimodal model could describe a roof, but it could not give us polygons with consistent geometry. We fine-tuned a segmentation model on a few hundred labelled tiles from the installer's own service area. It is narrower, and it is also measurable, retrainable and cheap to run per tile.

3. **Every draft goes to a person.** We could have auto-sent proposals above a confidence threshold. We chose not to, because the cost of a wrong proposal is a lost customer and a reputational hit, while the cost of a review is a few minutes. The engineer's edits are logged and feed the next round of prompt and labelling work.

## Evaluation and observability

The calculation core has a golden test set of worked examples from the installer's past proposals, one per state and connection type, maintained alongside the rule table. A rule change that alters a golden output fails CI until an engineer re-approves the example.

Segmentation is scored on a held-out set of labelled tiles using intersection over union per roof face, with a separate check on shading masks. The bill parser reports per-field confidence, and any field under 0.9 forces manual entry for that field only.

Every proposal carries a trace: tile identifiers, model versions, rule versions, computed values and the final draft. The drafter's post-check logs any attempt to introduce a number not present in the input, which has been our most useful signal for prompt drift.

## What we learned

Keeping the model out of the arithmetic was the decision that made everything else simple. Debugging a wrong number means reading a pure function and a rule row, never a prompt.

The review queue changed the engineers' job from producing proposals to checking them. Their edits in the first weeks told us more about what the drafter got wrong than any synthetic evaluation.

We would start the tariff rule table on day one next time. We built it in week three, after a prompt-based attempt made a mistake that an engineer caught by luck.
