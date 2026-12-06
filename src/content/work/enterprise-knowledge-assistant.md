---
title: "Enterprise knowledge assistant"
summary: "An internal assistant must never answer from a document the asker cannot open. We built retrieval that enforces access before ranking, not after."
problem: "Staff could not find answers across thousands of internal documents, and a naive search would have leaked restricted ones."
stack: ["Python", "Postgres + pgvector", "BM25", "Cross-encoder reranker", "FastAPI"]
pattern: "ACL-filtered hybrid RAG with reranking"
status: "internal"
order: 9
takeaway: "Access control is enforced as a pre-filter at retrieval time, never after generation, so restricted documents cannot leak into answers. Structure-aware chunking, hybrid BM25 plus dense retrieval and cross-encoder reranking keep answers grounded and cited."
---

## The operational problem

An internal knowledge base grows faster than anyone can organise it. Policies, runbooks, contracts and meeting notes sit in different systems with different permissions. People ask the same questions in chat because search returns ten near-duplicates and none of them is the current version.

The obvious fix, a chat assistant over everything, introduces a worse problem. If retrieval ignores permissions, the assistant will cheerfully summarise a document the asker was never allowed to read. We treated access control as the first requirement, ahead of answer quality.

## System architecture

Documents carry access control tags at ingestion. Retrieval applies those tags as a filter before any ranking happens. The answer stage only ever sees chunks the asker is allowed to see.

| Component | Responsibility |
| --- | --- |
| Ingestion workers | Pull documents from source systems, attach ACL tags from the source's own permissions, and version each document |
| Structure-aware chunker | Splits on headings and paragraphs, keeps tables as single chunks with their caption and header row attached |
| Hybrid index | A BM25 index and a dense vector index over the same chunk ids, both carrying the ACL tags |
| ACL pre-filter | Translates the asker's identity into a tag set and restricts both indexes to matching chunks before scoring |
| Cross-encoder reranker | Re-scores the merged candidate list against the question and keeps the top handful |
| Grounded answerer | Writes the answer from the reranked chunks only, with a citation per claim and a refusal when nothing qualifies |

The two indexes are queried in parallel and merged with reciprocal rank fusion. BM25 catches exact names, ticket ids and policy numbers; the dense index catches paraphrase. The reranker then does the expensive comparison on a short list rather than on everything.

Tables were the chunking problem that took longest. A row split from its header is meaningless to a model, so the chunker keeps each table whole and prefixes it with the nearest heading. Large tables are split by row groups, and every piece repeats the header.

## Three key engineering trade-offs

1. **Pre-filtering over post-filtering.** Filtering after ranking is simpler to build and leaks information through ranking behaviour. Pre-filtering means both indexes need the tags and the filter runs on every query, which costs index size and some latency. We took the cost.
2. **Hybrid retrieval over dense only.** Two indexes mean two things to keep in sync and a fusion step to tune. Dense-only retrieval missed exact identifiers often enough that the extra moving part paid for itself.
3. **Refusal over best effort.** When the reranked set scores below a threshold, the assistant says it could not find a supported answer and links to where to ask. This makes the assistant feel less capable in demos and keeps it from inventing policy.

## Evaluation and observability

We maintain a question set with reference answers and the chunk ids that should support them. Each change to chunking, fusion weights or the reranker runs the set and reports retrieval recall at the chunk level, answer faithfulness scored against the retrieved context, and answer relevance scored against the question.

Every query is traced with the asker's tag set, the candidate counts from each index, the reranker scores and the final citations. An ACL audit job replays recent queries and verifies that no returned chunk carried a tag outside the asker's set.

## What we learned

Access control shaped the architecture more than the model did. Once the pre-filter was in place, every other component could be swapped without a security review. The refusal path, which we added late, became the feature people trusted most.
