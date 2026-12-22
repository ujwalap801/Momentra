# Run Momentra locally

This guide starts the current application on a developer machine. It does not deploy the app publicly.

## Prerequisites

- Node.js 22 (`.nvmrc`), pnpm 11.25.0 (`packageManager` in the root `package.json`), and Git.
- Docker Desktop or Docker Engine with the Compose plugin for PostgreSQL 17, Redis 7, and Qdrant.
- A Google OAuth web client for sign-in. Register `http://localhost:3000/api/v1/auth/google/callback`. Calendar integration needs the separate callback `http://localhost:3000/api/v1/integrations/google-calendar/callback` and Calendar API access.
- Optional: free-tier Gemini credentials for generation, embedding, and transcription; Cloudinary credentials for private voice and document storage.

Use `localhost` consistently for browser-facing URLs. The Compose infrastructure ports are published only to local loopback. Do not commit `.env` or share it in chat.

## First-time setup

From a PowerShell terminal:

```powershell
git clone https://github.com/ujwalap801/Momentra.git
cd Momentra
node --version
npm install --global pnpm@11.25.0
pnpm install --frozen-lockfile
Copy-Item .env.example .env
```

If `.env` already exists, keep it; do not overwrite your local secrets. Set `POSTGRES_PASSWORD` to a local password and `DATABASE_URL` to the matching URL, for example `postgresql://momentra:<url-encoded-password>@127.0.0.1:5432/momentra?schema=public`. Set `REDIS_URL=redis://localhost:6379`, `QDRANT_URL=http://localhost:6333`, `WEB_ORIGIN=http://localhost:5173`, and `NODE_ENV=development`. For sign-in, set `JWT_SECRET` (at least 32 characters), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_LOGIN_CALLBACK_URL` to the registered login callback.

`TOKEN_ENCRYPTION_KEY` is needed for Calendar token encryption; generate a random 32-byte key encoded as 64 hexadecimal characters or base64. Keep it stable. The same Google client can request Calendar consent if its Calendar callback is registered. `VITE_API_BASE_URL` is optional locally; the web app defaults to `http://localhost:3000/api/v1`.

For AI, select provider, model, key, and embedding dimension independently using `AI_GENERATION_*`, `AI_EMBEDDING_*`, and `AI_TRANSCRIPTION_*` in `.env.example`. The current implemented provider value is `google`. `QDRANT_COLLECTION` belongs to one embedding provider/model/dimension combination. A change to any of those requires a new collection and reindex. Gemini free-tier use and data-handling terms must be checked in your own account before real personal data. Voice and document upload additionally need all three `CLOUDINARY_*` values.

## Everyday startup

Start Docker Desktop first. In terminal 1, from the repository root:

```powershell
docker compose --env-file .env -f infra/compose.yaml up -d
docker compose --env-file .env -f infra/compose.yaml ps
pnpm --filter @momentra/api db:migrate
pnpm dev:api
```

The migration command applies pending migrations; it is safe to run again. `pnpm dev:api` builds the API and runs it on port 3000 by default. If Prisma reports a connection error, confirm that PostgreSQL is healthy and `POSTGRES_PASSWORD` matches the URL-encoded password in `DATABASE_URL`.

In terminal 2, after the API build has finished:

```powershell
pnpm --filter @momentra/api start:worker
```

In terminal 3:

```powershell
pnpm dev:web
```

Open `http://localhost:5173`. `http://localhost:3000/api/v1/health/live` checks the process; `/api/v1/health/ready` also checks PostgreSQL. Stop the three processes with Ctrl+C. To stop infrastructure without deleting its volumes, run `docker compose --env-file .env -f infra/compose.yaml down`.

## Features and required settings

| Feature | Required local configuration |
| --- | --- |
| Login and text/journal/people/reminders | PostgreSQL, Redis, Google login OAuth, `JWT_SECRET` |
| Semantic Ask and indexing | Above plus Qdrant and generation/embedding provider settings |
| Voice | Above plus transcription settings and Cloudinary |
| Private text/PDF upload | Above plus Cloudinary; embedding and worker for indexing |
| Recaps | Generation settings and worker |
| Google Calendar | Calendar API and callback, `TOKEN_ENCRYPTION_KEY`, worker for sync |

Missing optional credentials produce an unavailable feature response; they do not trigger a paid provider. The browser may display saved content before indexing is complete. Queue processing requires the worker to be running.

## Checks

```powershell
pnpm lint
pnpm typecheck
pnpm build
pnpm test
pnpm --filter @momentra/api test:db
pnpm --filter @momentra/api eval:fixtures
```

Run `test:db` only against your local development PostgreSQL. Tests use synthetic fixtures. `eval:fixtures` is offline; `eval:retrieval` is an opt-in live provider evaluation that consumes quota. If you change the Prisma schema, regenerate the client with `pnpm --filter @momentra/api db:generate` and create a migration before using the change.

## Common failures

| Symptom | Check |
| --- | --- |
| Docker services do not start | Docker engine running; `.env` has `POSTGRES_PASSWORD`; `docker compose ... ps` |
| `db:migrate` fails | PostgreSQL health, correct database/user/password, URL encoding, port 5432 available |
| API startup fails | `DATABASE_URL`, `JWT_SECRET`, Google login credentials and callback are populated |
| Login redirects incorrectly | Google redirect URI exactly matches `.env`; use `localhost` for browser URLs |
| Ask reports unavailable | Worker, Qdrant, embedding and generation settings, model quota, indexing status |
| Voice/PDF fails | Cloudinary settings, file MIME and 5 MB limit, transcription setting for voice |
| Reminder stays scheduled or recap stays pending | Worker is running; Redis connected; inspect worker output |

For deployment-specific steps and limits, see the [staging runbook](../deployment/README.md).
