# Environment Variables

Status: architecture baseline; confirmed decisions in 03_TECH_STACK.md; other details are proposed until validated.

## Proposed configuration contract
Names are defaults, to be validated during implementation. No actual secrets included.
```dotenv
NODE_ENV=development
PORT=3000
WEB_ORIGIN=http://localhost:5173
DATABASE_URL=
REDIS_URL=
QDRANT_URL=http://localhost:6333
QDRANT_API_KEY=
QDRANT_COLLECTION=
JWT_SECRET=
TOKEN_ENCRYPTION_KEY=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_LOGIN_CALLBACK_URL=
GOOGLE_CALENDAR_CALLBACK_URL=
AI_GENERATION_PROVIDER=
AI_GENERATION_MODEL=
AI_GENERATION_API_KEY=
AI_EMBEDDING_PROVIDER=
AI_EMBEDDING_MODEL=
AI_EMBEDDING_API_KEY=
AI_EMBEDDING_DIMENSION=
AI_TRANSCRIPTION_PROVIDER=
AI_TRANSCRIPTION_MODEL=
AI_TRANSCRIPTION_API_KEY=
AI_TRANSCRIPTION_FALLBACK_MODELS=
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
BREVO_API_KEY=
```
Web: VITE_API_BASE_URL only; never expose provider secrets via VITE_ variables. Validate required variables per enabled feature at startup. Store local secrets in ignored .env; deployment secrets in host settings. Use separate credentials per environment. Optional integrations disabled when missing; required auth/database configuration fails fast.

Reminders require `DATABASE_URL` and the existing auth `JWT_SECRET`; due status processing requires the worker and its `REDIS_URL`. Google Calendar additionally requires `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALENDAR_CALLBACK_URL`, and `TOKEN_ENCRYPTION_KEY`. Set the callback to `http://localhost:3000/api/v1/integrations/google-calendar/callback` locally and register the same URI in Google Cloud OAuth settings. Use a random 32-byte encryption key encoded as 64 hexadecimal characters or base64. Keep the key stable; changing it makes stored Calendar credentials unreadable. No Calendar calls run while the integration is unconfigured or disconnected.

Rate limiting uses the existing `REDIS_URL` and introduces no new variables. When Redis is unavailable, chat, voice, reminder creation, and Calendar write actions return 503. Support mode uses the same `AI_GENERATION_*`, `AI_EMBEDDING_*`, and Qdrant settings as ordinary chat; its deterministic crisis fallback does not call AI.

Voice capture requires `AI_TRANSCRIPTION_PROVIDER`, `AI_TRANSCRIPTION_MODEL`, `AI_TRANSCRIPTION_API_KEY`, and the three `CLOUDINARY_*` values. Currently the transcription adapter supports `google`. The suggested model `gemini-3.5-flash-lite` supports audio input and has free-tier input/output according to [Google's model documentation](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite); confirm the account is on its free tier before use. `AI_TRANSCRIPTION_FALLBACK_MODELS` is optional (comma-separated, up to three total models). Recaps use the existing `AI_GENERATION_*` values. Date filtering needs no additional credentials. Keep real values only in local ignored `.env` or deployment secrets.

Private text/PDF uploads use the existing three `CLOUDINARY_*` variables for authenticated raw assets, plus `DATABASE_URL`, `REDIS_URL`, and the configured embedding provider/Qdrant settings for indexing. No new environment variable or paid AI service was introduced. Run `pnpm --filter @momentra/api db:migrate` before starting the updated API and worker.
