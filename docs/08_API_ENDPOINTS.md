# Api Endpoints

Status: architecture baseline; confirmed decisions in 03_TECH_STACK.md; other details are proposed until validated.

## Proposed REST contract
Prefix /api/v1. Authenticated routes derive user ID from session, never request body. JSON errors include code, message and requestId. Cursor pagination for lists; validate inputs. SSE for chat with delta, sources, done and error events.

| Method | Path | Purpose |
|---|---|---|
| GET | /auth/google, /auth/google/callback | OAuth flow |
| POST | /auth/logout, /auth/refresh | Session lifecycle |
| GET | /me | Profile |
| GET | /me/export | Owner-scoped JSON export without credentials or audio bytes |
| GET | /search?q=term | Case-insensitive text search across the caller's active memories and people |
| GET/POST | /memories | List/create |
| POST | /memories/voice | Upload one authenticated raw audio clip for background transcription |
| POST | /memories/file | Upload a private UTF-8 text or PDF file and create an indexed document memory |
| GET/PATCH/DELETE | /memories/:id | Read/edit/delete |
| GET | /memories/:id/audio | Owner-scoped playback of a private recording |
| GET | /memories/:id/file | Owner-scoped download of an original private document |
| POST | /memories/:id/transcribe | Retry a failed transcription |
| POST | /memories/:id/attachments | Authorized upload |
| POST | /memories/:id/reindex | Retry indexing |
| GET/POST | /journals | Date listing/create |
| GET/PUT | /journals/:date | Read or idempotently save one entry for a validated `YYYY-MM-DD` local calendar date |
| GET/POST | /summaries | List/request recap |
| GET | /summaries/:id | Read recap generation status and result |
| GET/POST | /people | List/create |
| GET/PATCH/DELETE | /people/:id | Read/update/delete |
| POST | /people/:id/relationships | Create directed link |
| DELETE | /people/:id/relationships/:relationshipId | Remove a directed link |
| POST | /people/:id/important-dates | Add birthday or anniversary |
| PATCH/DELETE | /people/:id/important-dates/:dateId | Edit/remove a date |
| GET/POST | /conversations | List/create |
| POST | /conversations/:id/messages | Stream grounded response |
| GET/POST | /reminders | List/create manual reminder |
| PATCH/DELETE | /reminders/:id | Edit/cancel |
| POST | /reminders/:id/complete | Complete a reminder; recurring reminders advance to their next due time |
| POST | /calendar/events/proposals | Save a reviewed Google Calendar event proposal |
| POST | /actions/:id/confirm | Execute approved proposal idempotently |
| GET | /integrations/google-calendar/connect, /integrations/google-calendar/callback | Calendar authorization |
| GET | /integrations/google-calendar | Connection status |
| DELETE | /integrations/google-calendar | Disconnect |
| GET | /calendar/events | Synced events |

Reminder implementation: `POST /reminders` requires a UUID `requestId`, title, future ISO `dueAt` with offset, IANA `timezone`, recurrence (`NONE`, `DAILY`, `WEEKLY`), and `confirmed: true`. An optional `memoryId` must belong to the caller. The UI reviews the exact details before sending. The worker marks due reminders `DUE`; they appear in the workspace. This release does not send email or push notifications. `PATCH` requires `confirmed: true`. Cancellation uses `DELETE` and completion uses `POST /reminders/:id/complete`.

Calendar implementation: connect uses separate OAuth consent with `calendar.events` scope and PKCE. `POST /calendar/events/proposals` accepts a UUID `requestId`, title, description, future ISO `startAt` and `endAt` with offsets, IANA `timezone`, and optional owner-scoped `reminderId`. Proposal expiry is 15 minutes. `POST /actions/:id/confirm` persists an operation and returns a pending event; the worker writes it to the primary calendar and retries with a stable event ID. `GET /calendar/events` reports `PENDING` or `SYNCED` status. Disconnect removes stored credentials and attempts revocation.
| GET | /health/live, /health/ready | Health checks |

Detailed DTOs and OpenAPI schemas to be finalized alongside each module; POST creation returns 201 or 202 for queued work.

Journal implementation: `GET /journals` returns the 50 most recent owner-scoped entries. `PUT /journals/:date` accepts `{ "content": "..." }` (1–20,000 trimmed characters) and returns the entry with its linked memory and indexing status. Repeating identical content leaves the memory version and index event unchanged. Dates are calendar dates, not UTC instants. The existing memory indexing outbox handles journal text.

Date retrieval: `GET /memories?from=YYYY-MM-DD&to=YYYY-MM-DD` filters by explicit `localDate` in PostgreSQL (inclusive, at most 366 days). New text and voice captures send the browser's local calendar date; journal entries use their selected date. Older records without `localDate` are not returned by date filtering. The unfiltered list still returns the 50 most recent memories.

Voice: `POST /memories/voice` accepts raw audio bytes (`audio/webm`, `audio/mp4`, or `audio/ogg`), at most 5 MB, with `X-Request-Id` UUID and optional `X-Local-Date`. The audio is uploaded to Cloudinary as an authenticated asset, then transcribed by the worker. The transcript becomes an editable memory and is indexed through the existing outbox. A failed transcription may be retried. Deletion queues private asset cleanup. Provider credentials stay on the server.

Documents: `POST /memories/file` accepts raw `text/plain` UTF-8 or `application/pdf` bytes, at most 5 MB, with `X-Request-Id` UUID, URI-encoded `X-Filename`, and optional `X-Local-Date`. A PDF may have at most 50 pages and the extracted text must contain 1–20,000 characters. The original is stored as an authenticated Cloudinary raw asset; extracted text becomes a `DOCUMENT` memory and is indexed by the existing outbox. Reusing the request ID with a different filename or file digest returns 409. `GET /memories/:id/file` returns the original only to its owner with attachment disposition and no cache. Ask's file control saves a document memory and waits for indexing. The next question may provide `attachedMemoryId` to use that specific owner-scoped indexed document as its evidence; request-ID retries must use the same attachment. The answer still validates citations and source versions.

Recaps: `POST /summaries` accepts `{ "period": "WEEK" | "MONTH", "startDate": "YYYY-MM-DD" }`. Weeks start Monday; months start on day one. The worker reads at most 100 owner-scoped dated memories from PostgreSQL, summarizes in batches with the configured generation provider, and stores source versions. The API returns `PENDING`, `READY`, or `FAILED`; unchanged requests are idempotent.

People: `POST /people` accepts `{ "requestId": "UUID", "name": "...", "notes": "..." }`; repeating the same request ID with identical fields returns the same person. Names are not treated as unique identities. A relationship accepts `{ "toPersonId": "UUID", "type": "PARENT" | "CHILD" | "PARTNER" | "SIBLING" | "FRIEND" | "OTHER" }`, where the source is the person in the path. Important dates accept `{ "kind": "BIRTHDAY" | "ANNIVERSARY", "month": 1..12, "day": 1..31, "year": 1..9999 | null }`; month and day must form a real calendar date, and February 29 is allowed without a year. Dates do not yet schedule reminders; leap-day reminder behavior remains a later decision. All reads and writes are owner-scoped, and duplicate directed links/dates are idempotent.

Chat `POST /conversations/:id/messages` accepts a UUID `requestId`, `question`, and optional `mode` (`ANSWER` default or `SUPPORT`). The mode is stored with each message and is part of request-ID idempotency. Support mode uses the same owner-scoped retrieval and citation validation, asks for a warm reflection based on saved evidence, and abstains when no evidence exists. A limited English crisis phrase check returns a deterministic safety response without an AI call. Chat, voice, reminders, and Calendar write actions have per-user Redis rate limits; a missing Redis service returns 503 for those actions.

`GET /me/export` returns `momentra-export-v1` JSON with the caller's profile, active memories, journal links, people, relationships, important dates, reminders, conversations, messages, recaps, calendar event details, and attachment metadata. It never includes OAuth tokens, JWT sessions, encryption keys, or private audio bytes. Each collection is limited to 10,000 rows; larger exports return 413 until paginated export is implemented. The response is private and not cacheable.

Workspace search: `GET /search?q=term` requires a trimmed 2–100 character term. It searches only the authenticated user's non-deleted memory content and people names/notes using case-insensitive substring matching. Results are capped at 50 memories and 50 people, and the API returns only fields needed by the results page. This is a basic exact-text search; semantic search remains in Ask Momentra.
