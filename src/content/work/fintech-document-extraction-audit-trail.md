---
title: "Fintech document extraction with an audit trail"
summary: "Loan and KYC documents arrived in dozens of layouts, and regulators needed every field traced to its source. We built extraction that shows its evidence."
problem: "Operations staff re-keyed loan and KYC documents by hand, and no extracted value could be traced back to the page."
stack: ["Python", "Postgres", "Document layout models", "Claude", "S3"]
pattern: "Traceable document extraction with review queue"
status: "anonymised"
order: 2
takeaway: "Every extracted field carries a confidence score and a pointer to its source region on the page, so any value can be traced back for a regulator. Low-confidence fields go to a human review queue, and corrections feed the evaluation set."
---

## The operational problem

A consumer lending platform received bank statements, identity documents, salary slips and address proofs from applicants and partner institutions. Across partners there were more than 40 layouts, and new ones appeared without notice. An operations team read each document and typed values into the loan system.

The slow part was tolerable. The unverifiable part was not. When a regulator or an internal auditor asked why an application was approved, the answer was a value in a database with no link to the page it came from. Any automation we proposed had to make that link explicit, or it would make the audit problem worse.

## System architecture

We built an extraction pipeline where every field carries three things: its value, a confidence score and the exact region on the source page it was read from. A reviewer sees the value next to a crop of the page. An auditor can open any approved application and walk from each field back to the pixels.

| Component | Responsibility |
| --- | --- |
| Intake and classification | Identifies document type and, where known, the partner layout; unknown layouts go to a separate queue |
| Layout analysis | Detects text blocks, tables and key-value regions with bounding boxes, independent of the model that reads them |
| Field extractor | A model call per document type that returns each required field with the bounding box it was read from and a self-reported confidence |
| Validator | Deterministic checks: date formats, checksum rules on identifiers, cross-field consistency such as statement totals matching line items |
| Review queue | Fields below threshold, failed validations and unknown layouts go to a reviewer with the page crop beside the value |
| Audit log | Append-only record of every extraction, every validation result and every human correction, keyed by application and document hash |
| Loan system adapter | Writes accepted values with their evidence references; writes are idempotent on document hash and field name |

The validator sits between the model and the review queue. A value with high model confidence that fails a checksum still goes to a reviewer. Confidence is a signal, not a decision.

## Three key engineering trade-offs

1. **Bounding boxes from layout analysis, not from the model's memory.** We could have trusted the extractor to return coordinates. We instead required every returned box to match a region found by the layout step, and rejected any field whose box did not. This cost some recall on messy scans and bought a guarantee that every citation points at real text.
2. **Per-field thresholds instead of one per document.** An identity number needs a near-certain read and a checksum pass. An employer name on a salary slip can tolerate more uncertainty because a human sees it anyway at underwriting. One threshold would have sent too much to review or too little. We set thresholds per field with the operations lead, and they are configuration, not code.
3. **Append-only audit log, even for corrections.** When a reviewer fixes a value, the original extraction stays in the log with the correction beside it. This doubled storage for corrected fields and made the audit story simple: nothing is ever overwritten. It also gave us a labelled dataset of model mistakes for free.

## Evaluation and observability

The evaluation set holds 600 documents across all known layouts, labelled field by field by the operations team during the first three weeks. Each pipeline change is scored on field-level exact match, on whether every box lands inside the layout region for that field, and on how many fields are routed to review. A change that improves accuracy by sending everything to a human is not an improvement, so the review rate is a first-class metric.

Every document run is traced: classification result, layout regions, extractor output, validator results and reviewer actions. A dashboard shows review volume per layout and per field, which is how we spot a partner that has changed their template before anyone reports it.

## What we learned

The audit trail was the feature, not a constraint on the feature. Once reviewers could see the crop beside each value, they trusted the system enough to review faster, and auditors stopped asking for the source document at all.

We underestimated unknown layouts. A classifier that confidently assigns a new template to the nearest known one produces plausible, wrong extractions. Routing low-similarity documents to a separate queue from the start would have saved a week of debugging.
