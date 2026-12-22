# Database Design

Status: architecture baseline; confirmed decisions in 03_TECH_STACK.md; other details are proposed until validated.

## PostgreSQL logical schema (proposed)
All private domain rows carry user_id; use UUID IDs, created_at/updated_at UTC, foreign keys and owner-scoped access. Cross-entity ownership enforced by composite foreign keys where applicable.

| Table | Key fields |
|---|---|
| users | id, email unique, timezone, display_name |
| auth_accounts | user_id, provider, provider_subject unique per provider |
| memories | id, user_id, kind, content, occurred_at, local_date, version, index_status, deleted_at |
| memory_chunks | id, user_id, memory_id, version, ordinal, text, embedding_model |
| journal_entries | id, user_id, memory_id unique, journal_date |
| people | id, user_id, name, notes |
| person_relationships | user_id, from_person_id, to_person_id, type |
| memory_people | user_id, memory_id, person_id |
| important_dates | id, user_id, person_id, kind, month, day, year nullable |
| attachments | id, user_id, memory_id, storage_key, mime, status |
| reminders | id, user_id, memory_id nullable, due_at, timezone, recurrence, status |
| calendar_events | id, user_id, reminder_id nullable, external_id, operation_id, status |
| integration_accounts | id, user_id, provider, encrypted_tokens, scopes |
| action_proposals | id, user_id, request_id, type, payload, status, expires_at |

Implemented reminders use owner-scoped optional memory links, request IDs for idempotent creation, and one-time/daily/weekly recurrence. Calendar events refer to a confirmed proposal and have a stable external ID derived from an operation ID. Google Calendar tokens are encrypted at rest. The worker marks due reminders and retries pending Calendar writes.
| conversations | id, user_id, title |
| messages | id, user_id, conversation_id, role, content, source_refs JSONB |
| memory_summaries | id, user_id, period_start, period_end, content, source_versions JSONB |
| action_proposals | id, user_id, type, args JSONB, expires_at, status |
| outbox_events | id, user_id, type, payload JSONB, status, attempts |
| ai_execution_logs | id, user_id, model, operation, latency_ms, token_counts, status |

## Indexes and constraints
Memories (user_id, occurred_at), reminders (status, due_at), chunks unique (memory_id, version, ordinal), journal (user_id, journal_date), messages (conversation_id, created_at), outbox (status, created_at). Prevent self relationships and duplicate directed edges. Validate partial birth dates and leap-day recurrence policy. Do not infer identity from names alone.

The implemented People tables use composite owner-scoped foreign keys. `people` stores a per-user idempotency request ID; relationship rows are directed and reject self links; important dates permit a missing year. Leap-day recurrence for future reminders is not defined yet.

`messages.mode` distinguishes factual answers from supportive reflections. `memories.index_status = DELETED` records completed vector cleanup; deleted rows remain as content-free tombstones so queued cleanup can be reconciled after restart.

Private text/PDF ingestion uses `memories.kind = DOCUMENT` and the existing owner-scoped `attachments` relation. Document attachments store a private Cloudinary raw asset ID, original filename, MIME type, SHA-256 digest for idempotency, and `READY` status. Extracted text is the memory content and follows the existing indexing and deletion pipeline. The original file is removed by the attachment cleanup worker after memory deletion.

## Qdrant
Collection per embedding configuration; point ID = chunk UUID; payload owner_id, memory_id, version, occurred_at, category, person_ids. Index owner and filter fields; require owner filter on every search. SQL is source of truth; no original-only records in Qdrant. Redis is not durable business storage.
