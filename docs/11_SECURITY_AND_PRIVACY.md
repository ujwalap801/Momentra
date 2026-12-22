# Security And Privacy

Status: architecture baseline; confirmed decisions in 03_TECH_STACK.md; other details are proposed until validated.

## Threat controls
- Tenant isolation in SQL queries, relationships, vector filters and media authorization; test IDOR and cross-user retrieval.
- OAuth state and PKCE where supported; separate calendar consent and least-privilege scopes. Encrypt refresh tokens; rotate secrets. HttpOnly Secure cookies, CSRF protection and explicit CORS allowlist. Prefer same-site deployment/proxy; verify cross-origin cookie behavior.
- Treat memories and provider outputs as untrusted; allowlisted tools, schema validation and explicit confirmation of exact write arguments.
- Private signed media access, type/size limits, no public family audio or photos.
- No raw journals, tokens or prompt content in routine logs. Explain external AI processing and verify free-tier data handling before using real personal data; use synthetic demo data until verified.
- Google's Gemini free tier says submitted content may be used to improve its products ([pricing and data-use terms](https://aistudio.google.com/docs/pricing)). Voice recordings sent for transcription and memory excerpts sent for recaps therefore need clear user disclosure. Reassess provider/data handling before using real sensitive memories.
- Delete authoritative records and derived vectors, summaries, media and applicable caches; retry cleanup and document backup retention. Disconnect revokes integration access where supported.
- Rate limit upload/chat/actions; enforce token budgets. Provide export/deletion controls. Supportive chat is not medical advice; crisis responses should prioritize appropriate real-world support.

No compliance certification or security audit is claimed.

Memory deletion now clears the source text in the soft-deleted PostgreSQL row, invalidates overlapping recaps, and scrubs owner-scoped assistant replies whose source references include that memory. Vector and private audio removal remain queued worker operations and require the worker to complete. Chat rechecks cited memory versions immediately before saving an answer. Database integration tests must be run with local PostgreSQL to verify the JSON source-reference query.

Browser mutations with cookies now require a matching Origin or Referer and reject `Sec-Fetch-Site: cross-site`. Chat (10/min), voice upload/retry (10/hour), reminder creation (30/hour), and Calendar proposal/confirmation (20/hour) use owner-keyed Redis counters. These paths fail closed with 503 if Redis is unavailable. The worker rescans deleted records after restart and retries vector/audio cleanup until marked deleted. Support mode avoids diagnosis and personal claims without saved evidence; its English crisis phrase rule is a narrow safety fallback, not a full risk assessment. [WHO guidance](https://www.who.int/news-room/questions-and-answers/item/suicide) supports directing immediate-risk users to emergency services and trusted people.

The account export includes owner-scoped content and excludes stored tokens, sessions, and audio bytes. It has a 10,000-row-per-collection cap and `Cache-Control: private, no-store`. A complete account deletion workflow still needs a durable external cleanup record before cascading database deletion.

Private document upload accepts only UTF-8 text and PDFs with a PDF signature, capped at 5 MB and 20,000 extracted characters. Original files use authenticated Cloudinary raw assets, owner-scoped downloads, attachment disposition and `nosniff`. Deleted document assets are retried by the same durable attachment cleanup path as voice. PDF parsing is performed server-side; live deployment should set a request timeout and monitor parser resource use before accepting untrusted public uploads at scale.

An Ask attachment ID is checked against the caller's owner ID, document kind, index status and active attachment before it can become evidence. Only a bounded extract enters the AI prompt, and the returned citation is checked against the current memory version before saving.
