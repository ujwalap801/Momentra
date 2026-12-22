# Ai Evaluation Strategy

Status: architecture baseline; confirmed decisions in 03_TECH_STACK.md; other details are proposed until validated.

## Dataset
Create 40–60 synthetic labeled queries across semantic paraphrases, dates, people, contradictions, no-answer, cross-user attacks and action proposals. Include source memory IDs and expected facts; keep held-out cases separate.

## Metrics
Recall@k and MRR for retrieval; source precision and grounded claim rate for answers; abstention accuracy; schema validity; action argument accuracy; latency p50/p95 and token usage. Human review complements automated checks; optional judge model is not sole authority.

## Proposed release targets (not measured)
Recall@5 ≥ 85%, grounded claim rate ≥ 90%, zero cross-user leaks and unauthorized actions on test suite. Report sample size, failures and free-tier throttling. Compare dense baseline against hybrid/filtering; record model/config/version and results in reproducible JSON or CSV. Run regression after prompt, embedding or retrieval changes.

## Synthetic dense retrieval baseline

`pnpm --filter @momentra/api eval:fixtures` validates the local fixture inventory without network calls. `pnpm --filter @momentra/api eval:retrieval` explicitly calls the configured embedding provider using 40 labeled synthetic queries and writes `retrieval-eval-report.json` in `apps/api`. It computes recall@5, MRR, query latency p50/p95, and an owner-filter leak count. It compares embeddings in memory; it does not measure Qdrant indexing, answer grounding, or production latency. Reports are ignored by Git by default; review and intentionally add a sanitized report if it is used as interview evidence. No result or target is claimed until the live command is run. This command requires `AI_EMBEDDING_PROVIDER`, `AI_EMBEDDING_MODEL`, `AI_EMBEDDING_API_KEY`, and `AI_EMBEDDING_DIMENSION` and may consume provider quota.

The offline fixture command now computes a lexical BM25 reference score. The live command compares dense embeddings with BM25 plus reciprocal rank fusion over the same owner-scoped synthetic corpus, and includes four cross-owner probe queries. Both paths reuse the same embedding calls; no additional AI service or dependency is introduced. This comparison is an evaluation experiment and does not change the production dense retrieval path. It does not evaluate no-answer accuracy or the actual Qdrant sparse index. Only run the live command after verifying the configured project has free-tier embedding access.
