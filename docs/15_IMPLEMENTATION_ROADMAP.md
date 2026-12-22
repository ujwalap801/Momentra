# Implementation Roadmap

Status: architecture baseline; confirmed decisions in 03_TECH_STACK.md; other details are proposed until validated.

## Four-week target (ambitious, not a guarantee)
| Week | Deliverable | Exit criterion |
|---|---|---|
| 1 | Monorepo, auth, Docker, PostgreSQL, Qdrant, text RAG | Save text and retrieve cited answers |
| 2 | Voice, journal, date retrieval, recaps, baseline evals | Capture and summarize synthetic daily entries |
| 3 | People, dates, reminders, calendar proposals | Confirmed reminder and calendar demo |
| 4 | Personalization, hybrid comparison, security, tests, deployment | Reproducible demo and interview-ready README |

## Prioritization
If quota or time blocks voice/calendar, ship robust text RAG, journal and evaluation first; document limitations. Photo processing and knowledge graphs stay in Phase 2.

## Interview evidence
Architecture diagram, indexing/query walkthrough, baseline vs improved retrieval metrics, failure handling demo, tradeoff notes and short demo recording. Explain why exact/date SQL retrieval is not vector search.

The Week 4 evaluation slice includes a 40-query synthetic dense retrieval harness and memory deletion scrubbing. Live metrics, hybrid comparison, broader security regression, and deployment verification still require execution and review.

The next slice adds an offline BM25 reference and an optional dense-versus-hybrid comparison with owner-isolation probes. Production retrieval remains dense until measured results justify a change. Live metrics, Qdrant sparse indexing, no-answer evaluation, and deployment verification remain open.

The security and companion slice adds per-user rate limits, stronger browser mutation origin checks, database-backed retries for deleted vectors/audio, and a grounded supportive chat mode. Database integration, live provider smoke tests, deployment, export/account deletion, and a broader safety evaluation remain open release work.

Database migrations and eight synthetic PostgreSQL integration tests passed locally after the security/companion slice. Owner-scoped JSON export is implemented; private audio files are excluded. Complete account deletion, production hosting decisions, end-to-end browser tests, live free-tier provider validation, and deployment verification remain open.

The Stitch alignment slice now has one app shell, an actual dashboard, owner-scoped text search, recent chats, journal calendar, and improved reminder actions. User-approved Phase 2 text/PDF ingestion adds private document memories through the existing index and cleanup paths. Ask can attach one indexed document directly to a question, with owner and citation checks. Browser visual comparison, live Cloudinary/PDF smoke testing, and push or email notifications remain open.
