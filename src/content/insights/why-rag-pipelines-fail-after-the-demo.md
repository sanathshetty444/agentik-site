---
title: "Why RAG pipelines fail after the demo"
summary: "Demo corpora are small and clean. Production corpora are stale, permissioned and full of tables. Retrieval has to be engineered and measured, not assumed."
date: "2026-11-18"
readMinutes: 4
tags: ["Retrieval", "Evaluation"]
service: "ai-infrastructure"
work: "enterprise-knowledge-assistant"
takeaway: "RAG demos succeed on small, clean corpora and fail in production on stale documents, permissions, tables and duplicates. Fixing it means measuring retrieval, going hybrid, reranking and running faithfulness evaluation on every release."
---

The demo works. Twenty curated PDFs, a vector store, a prompt that says "answer from the context", and the answers look right. Then the corpus becomes the real one: eleven thousand documents, four years of revisions, half of them restricted, a third of them mostly tables. The same pipeline starts answering confidently from the wrong year, from a document the user is not allowed to see, or from the middle of a table it cannot read.

None of this is a model problem. It is a retrieval and data problem, and it shows up only when the corpus stops being a demo.

## What changes between the demo and production

| Demo corpus | Production corpus | What breaks |
| --- | --- | --- |
| Tens of documents | Thousands to millions | Top-k recall drops; similar documents crowd out the right one |
| One version of each | Drafts, revisions, duplicates | The answer cites a superseded policy |
| Everyone can read everything | Document and section-level ACLs | The assistant leaks what the user cannot open |
| Mostly prose | Tables, forms, scanned pages | Chunks split rows from headers; numbers lose their column |
| Hand-checked questions | Open-ended, ambiguous questions | Retrieval returns plausible but unrelated passages |

Each row is a separate engineering decision. Teams that treat retrieval as a library call rather than a system they own get all five at once.

## Chunking is a parsing problem

Fixed-size chunking at 512 tokens is the default in most tutorials, and it is the first thing we replace. A table chunked by token count becomes a list of numbers with no header. A policy document chunked without its heading path loses the context that says which product the rule applies to.

What works in practice is structure-aware chunking: parse headings, keep tables whole or split them by row with the header repeated, and prefix every chunk with its document title and heading path. The chunk text gets longer, but the retriever now has the words a user would actually type.

```python
def chunk_table(table: Table, max_rows: int = 12) -> list[Chunk]:
    header = table.header_markdown()
    return [
        Chunk(
            text=f"{table.doc_title} > {table.section}\n{header}\n{rows}",
            metadata={"doc_id": table.doc_id, "acl": table.acl, "kind": "table"},
        )
        for rows in table.row_batches(max_rows)
    ]
```

## Dense retrieval alone is not enough

Embedding similarity is good at paraphrase and poor at exact terms. Product codes, error strings, invoice numbers and legal clause references are exactly what enterprise users search for, and dense retrievers routinely miss them. Hybrid retrieval, BM25 for lexical match fused with dense vectors for semantic match, is the baseline we start from, not an optimisation we add later.

Hybrid retrieval returns more candidates, which makes reranking necessary. A cross-encoder reranker scores each query and passage pair together and reorders the top 30 or 50 into a top 6 that the model actually sees. It costs tens of milliseconds and is usually the single largest quality improvement in the pipeline.

## Permissions belong in the index, not the prompt

Filtering by ACL after retrieval is a correctness bug waiting to happen: the passage is already in memory, and a single missed filter puts it in the answer. We tag every chunk with its ACL at indexing time and apply the filter inside the retrieval query, so a restricted chunk is never a candidate. This is how we built the [enterprise knowledge assistant](/work/enterprise-knowledge-assistant), and it shaped the chunker, the index schema and the evaluation set.

## Measure retrieval before you measure answers

If retrieval is wrong, no prompt will fix the answer. We build a retrieval evaluation set first: a few hundred real questions, each labelled with the chunk or document that should be retrieved. Then we track recall at k and mean reciprocal rank on every change to the chunker, the embedding model or the fusion weights.

Only after retrieval is stable do we evaluate answers, and there we look at faithfulness (is every claim supported by a retrieved passage) and citation accuracy (does the cited passage actually contain the claim) rather than a general quality score.

| Metric | What it catches | When to run |
| --- | --- | --- |
| Recall at 6 | The right chunk is not in the context | Every index or chunker change |
| MRR | The right chunk is present but ranked low | Reranker and fusion tuning |
| Faithfulness | The model added something the context does not say | Every prompt or model change |
| Citation accuracy | The citation points at the wrong passage | Every release |

## Observability is what makes it fixable

A production RAG system needs a trace per request that records the query, the rewritten query if any, every retrieved chunk with its score and ACL, the reranked set, the prompt and the answer. When a user reports a wrong answer, the trace shows in seconds whether the failure was retrieval, ranking or generation. Without it, every bug report becomes a guess.

## Where the work actually is

Roughly a tenth of the effort in a production retrieval system goes into the model call. The rest is parsing, indexing, permissions, evaluation and tracing. That is the work we take on under [AI infrastructure and knowledge systems](/services#ai-infrastructure), and it is the work that decides whether the demo survives contact with the real corpus.
