---
title: "HVAC fault diagnosis assistant"
summary: "Technicians diagnosed faults from manuals and gut feel, and a wrong call meant a second visit. We built an assistant grounded in telemetry and manuals."
problem: "Field technicians misdiagnosed faults from scattered manuals and sensor logs, and every wrong call cost a repeat visit."
stack: ["Python", "Postgres", "pgvector", "Claude", "OpenTelemetry"]
pattern: "Telemetry-grounded RAG with confidence gating"
status: "anonymised"
order: 1
takeaway: "Field diagnosis improves when the assistant reasons over live telemetry and the equipment's own manuals, then ranks faults with cited evidence. Low-confidence cases route to a senior technician instead of guessing."
---

## The operational problem

A regional HVAC services company sent technicians to sites with a work order, a phone and whatever they remembered from training. Equipment documentation lived in PDFs across six manufacturer portals. Controller logs could be downloaded on site but nobody had time to read 4,000 lines of telemetry in a plant room. Photos of nameplates and error codes went into a group chat where a senior technician answered when free.

The result was a diagnosis made under time pressure with partial information. When it was wrong, the technician ordered the wrong part, returned a week later and started again. The company wanted every technician to have the senior engineer's judgement available on site, without turning the senior engineer into a full-time help desk.

## System architecture

We built an assistant that takes the work order, the controller log export and any photos, then returns a ranked list of likely faults. Each candidate carries the evidence that supports it: the telemetry pattern, the manual section and the error code mapping. Nothing is presented without a citation the technician can open.

| Component | Responsibility |
| --- | --- |
| Document ingestion | Parses manufacturer manuals, keeps fault tables and wiring diagrams as intact chunks, tags each chunk with model family and firmware range |
| Telemetry normaliser | Converts six controller log formats into one schema of timestamped sensor readings and alarm events |
| Pattern extractor | Deterministic rules that flag known signatures, such as a compressor cycling faster than its minimum off time or a superheat reading outside the band for the measured ambient |
| Retriever | Hybrid search over manual chunks, filtered by equipment model before any ranking happens |
| Reasoner | A model call that receives the flagged patterns, the retrieved sections and the photos, and produces ranked candidates with evidence links |
| Confidence gate | Scores each candidate on evidence coverage; below a threshold the case is routed to a senior technician with the assembled evidence attached |
| Technician app | Mobile view of candidates, evidence and a one-tap outcome report after the repair |

The telemetry normaliser and pattern extractor run before any model is involved. The model sees sensor signatures already named by rules, not raw numbers, which keeps its job to reasoning across evidence rather than arithmetic.

## Three key engineering trade-offs

1. **Rules before the model for telemetry.** We could have asked the model to interpret raw sensor logs directly. We chose deterministic pattern rules written with the senior engineer instead, because the thresholds are physical facts, not language, and a rule either fires or it does not. The model reasons over named patterns, which makes its output auditable.
2. **Filter by equipment model before retrieval, not after.** Manuals for different models share vocabulary and layout. Ranking across all of them and discarding mismatches afterwards let wrong-model sections into the top results. Pre-filtering on model family and firmware range from the nameplate photo removed that failure mode at the cost of a stricter ingestion schema.
3. **A confidence gate instead of always answering.** A ranked list with weak evidence is worse than no list, because it anchors the technician. Candidates need evidence from at least two independent sources, telemetry and documentation, to be shown as a recommendation. Otherwise the case goes to a senior technician, with everything the assistant found already attached.

## Evaluation and observability

The evaluation set started with 180 closed work orders where the actual fault was recorded after repair. Each run of the assistant is scored on whether the confirmed fault appears in the top three candidates and whether every cited evidence link resolves to a real section. Both checks run in CI against every change to prompts, rules or the ingestion pipeline.

Every request is traced end to end with OpenTelemetry: normaliser output, fired rules, retrieved chunks, the model call and the gate decision. When a technician reports a wrong recommendation, we can replay the exact inputs. The outcome report after each repair feeds back into the evaluation set, so the set grows with real cases rather than invented ones.

## What we learned

The hardest part was not retrieval or prompting. It was agreeing with the senior engineer on what each telemetry signature means and writing that down as a rule. That conversation produced more value than any model choice, and it is the part a future engineer can read and extend.

We would start the outcome report earlier. The first four weeks ran without it, and we lost real cases that would have strengthened the evaluation set. Closing the loop from the first day is now how we scope every diagnosis system.
