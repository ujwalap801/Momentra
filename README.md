# Momentra

**Capture anything. Remember everything. Act at the right time.**

Momentra is a personal memory and productivity app. It stores text, voice, journal entries, and private documents; retrieves saved information with source-linked AI answers; and helps users manage people, recaps, reminders, and confirmed Google Calendar events.

## What works today

| Area | Current behavior |
| --- | --- |
| Identity | Google sign-in, private user sessions, refresh and sign-out |
| Capture | Text memories, voice transcription, UTF-8 text/PDF ingestion, local dates |
| Recall | Owner-scoped search and AI answers linked to current memory sources |
| Organize | Daily journals, people and relationships, weekly/monthly recaps |
| Act | Confirmed reminders and separately authorized Google Calendar proposals |
| Privacy | Owner-scoped reads and writes, private media, data export, queued artifact cleanup |

AI generation, embedding, and transcription are configurable capabilities. The current adapter implementation supports Google Gemini; missing credentials leave those features unavailable rather than calling a paid fallback. Local development uses synthetic data for tests. The app is **not publicly deployed**.

## Architecture

```mermaid
flowchart LR
  Browser[React + Vite web] --> API[NestJS API]
  API --> PG[(PostgreSQL: source of truth)]
  API --> Q[(Qdrant: derived vectors)]
  API --> Redis[(Redis / BullMQ)]
  Redis --> Worker[Background worker]
  Worker --> PG
  Worker --> Q
  API --> AI[AI adapter]
  Worker --> AI
  API --> Media[Private Cloudinary media]
  Worker --> Media
  API --> Calendar[Google Calendar]
```

The API handles authentication, validation, and synchronous requests. The worker handles transcription, indexing, recaps, artifact cleanup, and scheduled actions. A PostgreSQL outbox records work in the same transaction as the source change. Qdrant is a rebuildable index; PostgreSQL remains authoritative.

## Run locally

**Prerequisites:** Node.js 22, pnpm 11.25.0, Docker with Compose, and Git. Google OAuth credentials are required to sign in. Gemini and Cloudinary credentials are required only for their respective AI and media features. See [local setup](docs/local-setup/README.md) for credential names and callback URLs; keep real values in the ignored root `.env`.

```powershell
git clone https://github.com/ujwalap801/Momentra.git
cd Momentra
pnpm install --frozen-lockfile
Copy-Item .env.example .env
# Fill the local .env before starting services.
docker compose --env-file .env -f infra/compose.yaml up -d
pnpm --filter @momentra/api db:migrate
```

Then use three terminals from the repository root:

```powershell
pnpm dev:api
pnpm --filter @momentra/api start:worker
pnpm dev:web
```

Open `http://localhost:5173`. Check API readiness at `http://localhost:3000/api/v1/health/ready`. The API is versioned under `/api/v1`. After the first install, reuse the [short startup sequence](docs/local-setup/README.md#everyday-startup).

## Verify changes

```powershell
pnpm lint
pnpm typecheck
pnpm build
pnpm test
```

Database integration tests additionally require the local PostgreSQL container and migrations: `pnpm --filter @momentra/api test:db`. Offline retrieval fixtures run without provider calls using `pnpm --filter @momentra/api eval:fixtures`. Live provider evaluation is opt-in and uses quota. Test fixtures are synthetic; no real personal memories belong in test data.

## Project map

- `apps/web/src`: React workspaces and shared app shell.
- `apps/api/src/modules`: NestJS domain modules, provider adapters, and retrieval code.
- `apps/api/src/worker`: BullMQ consumers and outbox dispatch.
- `apps/api/prisma`: PostgreSQL schema and migrations.
- `packages/config`, `packages/contracts`: shared configuration checks and API types.
- `infra`: local and production Compose files plus the API Dockerfile.
- `docs`: requirements, architecture, security, testing, design handoff, and deployment notes.

## Known limits

The current chat response is JSON rather than streamed SSE. Production hosting, live provider quotas, end-to-end browser tests, backup restoration, a full reindex command after an embedding-model change, and complete account deletion still need work. The Google Gemini free tier has data-handling terms to review before storing sensitive real memories. No production security audit or uptime guarantee is claimed. See [security and privacy](docs/11_SECURITY_AND_PRIVACY.md), [roadmap](docs/15_IMPLEMENTATION_ROADMAP.md), and the [deployment runbook](docs/deployment/README.md).
