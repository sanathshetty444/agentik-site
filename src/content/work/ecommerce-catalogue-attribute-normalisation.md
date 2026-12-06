---
title: "E-commerce catalogue attribute normalisation"
summary: "Search and recommendations failed because the catalogue data was wrong. We fixed the data with LLMs, fine-tuned classifiers and merchandiser feedback."
problem: "Tens of thousands of SKUs had inconsistent attributes, so search filters and recommendations kept returning the wrong products."
stack: ["Python", "Postgres", "pgvector", "Fine-tuned classifiers", "Claude"]
pattern: "LLM plus fine-tuned classifiers for catalogue data quality"
status: "anonymised"
order: 3
takeaway: "Search and recommendations failed because catalogue attributes were inconsistent, not because the models were weak. LLM normalisation for the long tail, fine-tuned classifiers for the hot paths and embedding-based dedupe fixed the data first."
---

## The operational problem

A marketplace with a multi-category catalogue had sellers entering product attributes by hand. The same material appeared as "SS", "stainless", "stainless steel" and "steel (stainless)". Sizes mixed units. Colour fields held marketing names. Thousands of listings were duplicates of each other with slightly different titles.

Search filters were built on these attributes, so a filter for stainless steel missed most of the stainless steel products. Recommendations trained on the same data learned the noise. The team had already tried a better ranking model, which did not help, because the problem was the data under it. Merchandisers were correcting attributes by hand at a pace the catalogue outgrew every week.

## System architecture

We built a normalisation pipeline that reads each listing, maps every attribute to a controlled vocabulary with a confidence score, flags probable duplicates and sends uncertain cases to merchandisers. Merchandiser decisions feed back into the models and into the evaluation set.

| Component | Responsibility |
| --- | --- |
| Vocabulary service | The controlled list of attribute values per category, with synonyms and units, owned by merchandising and versioned |
| Attribute classifiers | Fine-tuned small models for the five highest-volume attributes, such as material and colour, returning a vocabulary value and confidence |
| LLM normaliser | Handles the long tail of attributes and categories where a classifier has too little training data, constrained to output only vocabulary values |
| Duplicate detector | Embeds title, normalised attributes and images; candidate pairs above a similarity threshold go to a pairwise model that decides same or different |
| Merchandiser queue | Low-confidence attributes and duplicate candidates presented with the original listing, the proposed value and the evidence |
| Feedback store | Every merchandiser decision recorded as a labelled example, split into training and held-out evaluation sets |
| Catalogue writer | Applies accepted values to the catalogue with a provenance tag naming the source: classifier, LLM or human |

Classifiers run on every listing update in milliseconds. The LLM normaliser runs only for attributes the classifiers do not cover, which keeps per-listing cost predictable.

## Three key engineering trade-offs

1. **Classifiers for the hot path, an LLM for the long tail.** An LLM could normalise every attribute, and it did during the first two weeks. At catalogue scale that was slow and expensive for attributes with a handful of valid values. We fine-tuned small classifiers on merchandiser corrections for the five attributes that made up most of the volume and kept the LLM for everything else. The split is reviewed as the feedback store grows.
2. **Constrained output over free text.** The LLM normaliser can only return values from the vocabulary service for that category, or an explicit "unknown". Free-text answers looked better in demos and introduced new variants of the exact problem we were fixing. Constraining output also made evaluation a simple exact match.
3. **Duplicate decisions by a pairwise model, not a similarity cutoff.** Embedding similarity found candidates well but could not tell a 500 ml bottle from a 1 litre one with the same packaging. We kept embeddings for recall and added a pairwise model that sees both listings and their normalised attributes before deciding. It is slower per pair and runs only on candidates above the recall threshold.

## Evaluation and observability

The evaluation set is built entirely from merchandiser corrections, held out before any training. Every change to a classifier, the LLM prompt or the vocabulary is scored on exact match per attribute, on the share of listings routed to the queue and on duplicate precision at the pairwise stage. Vocabulary changes trigger a full re-score, because a renamed value can silently invalidate thousands of labels.

Each listing carries provenance for every attribute, so a search problem can be traced to the component that set the value. Queue volume per category is charted weekly, which shows where the classifiers need more data and where the vocabulary itself is unclear to humans.

## What we learned

The vocabulary was the real product. Until merchandising owned a single, versioned list of valid values, no model could be right, because right was not defined. Getting that list agreed took longer than building the pipeline and mattered more.

We would add provenance tags from the first week. For a while we could not tell whether a bad value came from a seller, a classifier or a merchandiser, and every investigation started from zero.
