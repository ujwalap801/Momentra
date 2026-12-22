# Run Momentra locally

Use the quick start below whenever you want to run the current application. The later sections explain initial setup and individual services.

## Quick start: every time you run the app (Windows PowerShell)

Start Docker Desktop and wait for its engine to show **Running**. Open PowerShell and use Node 22 (the version in `.nvmrc`). The root `.env` must already contain your local database, Google sign-in, and AI settings. Keep `.env` out of Git.

**Terminal 1 — start PostgreSQL, Redis, and Qdrant, then launch the API:**

```powershell
cd D:\MemoryClutch\MemoryClutch
node --version
docker compose --env-file .env -f infra/compose.yaml up -d
docker compose --env-file .env -f infra/compose.yaml ps
pnpm --filter @momentra/api db:migrate
pnpm dev:api
```

`pnpm dev:api` builds the API before starting it. Wait until it is listening before starting the worker.

**Terminal 2 — start the background indexing worker:**

```powershell
cd D:\MemoryClutch\MemoryClutch
pnpm --filter @momentra/api start:worker
```

The same worker also transcribes voice notes and generates recaps. To enable voice, fill `AI_TRANSCRIPTION_PROVIDER`, `AI_TRANSCRIPTION_MODEL`, `AI_TRANSCRIPTION_API_KEY`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` in your ignored root `.env`, then restart the API and worker. Set the transcription model to one that supports audio input on your free tier. Recaps use the existing generation settings.

**Terminal 3 — start the website:**

```powershell
cd D:\MemoryClutch\MemoryClutch
pnpm dev:web
```

Open `http://localhost:5173`. The API readiness check should return `{"status":"ok"}`:

```powershell
curl.exe http://127.0.0.1:3000/api/v1/health/ready
```

If `db:migrate` reports `Schema engine error`, check that `DATABASE_URL` uses the `momentra` database user and database name shown in the [PostgreSQL setup](#phase-1b1-postgresql-setup), and that its password matches `POSTGRES_PASSWORD`. Confirm PostgreSQL is running with `docker compose --env-file .env -f infra/compose.yaml ps`.

When finished, press **Ctrl+C** in the API, worker, and web terminals. To stop the Docker services while keeping their data:

```powershell
cd D:\MemoryClutch\MemoryClutch
docker compose --env-file .env -f infra/compose.yaml down
```

### Only after a fresh clone or dependency change

Install Node 22 and pnpm 11.25.0, then run `pnpm install --frozen-lockfile` from the repository root. Create `.env` with `Copy-Item .env.example .env` only if it does not already exist, and fill in the values locally. Do not overwrite an existing `.env` containing your secrets. Run `pnpm install --frozen-lockfile` again when `pnpm-lock.yaml` changes.

## 1. Get the code and install tools

Install Git and [Node.js 22.20.0](https://nodejs.org/en/download). If you already use `nvm` on macOS, Linux, or WSL, run `nvm install` and `nvm use` from the repository root to use the version in `.nvmrc`. Install [Docker Desktop or Docker Engine with Compose](https://docs.docker.com/get-docker/) if you plan to start the local services.

Clone the repository if needed. Use the branch or checkout that contains the Phase 1A files. You should see both `package.json` and `pnpm-lock.yaml` at the root.

```sh
git clone https://github.com/ujwalap801/Memory-clutch.git
cd Memory-clutch
```

Install the pinned pnpm version and all workspace dependencies.

```sh
node --version
npm install --global pnpm@11.25.0
pnpm --version
pnpm install --frozen-lockfile
```

## 2. Create your local dotenv file

Run the command for your shell once, if `.env` doesn't already exist.

```sh
cp .env.example .env
```

On Windows PowerShell, use `Copy-Item .env.example .env`.

| Variable            | What to put in your local `.env`                                                           |
| ------------------- | ------------------------------------------------------------------------------------------ |
| `NODE_ENV`          | Leave blank for `development`. The API also accepts `test` and `production`.               |
| `PORT`              | Leave blank for API port `3000`, or set an unused port if needed.                          |
| `POSTGRES_PASSWORD` | Leave blank when running just the apps. Set a local-only password before starting Compose. |

The API loads the root `.env` when started with `pnpm dev:api`. Compose loads it through the explicit `--env-file .env` flag below. Keep your values in `.env`, which Git ignores. The web starter needs no environment variables. Phase 1A requires no Google, AI, or other external API credentials.

## 3. Start the apps

From the repository root, open two terminals. In the first, run the web app.

```sh
pnpm dev:web
```

Open the address Vite prints, usually `http://localhost:5173`. In the second terminal, build and start the API.

```sh
pnpm dev:api
```

In a third terminal, check both health endpoints. Replace `3000` if you set a different `PORT`. Each returns `{"status":"ok"}`.

```sh
curl --fail http://127.0.0.1:3000/api/v1/health/live
curl --fail http://127.0.0.1:3000/api/v1/health/ready
```

On Windows PowerShell, use `curl.exe`. Readiness reports API initialization. Press Ctrl+C in the web and API terminals to stop them.

## 4. Start the optional local services

Start Docker and set `POSTGRES_PASSWORD` in `.env` first. From the repository root, run:

```sh
docker compose version
docker compose --env-file .env -f infra/compose.yaml config --quiet
docker compose --env-file .env -f infra/compose.yaml up -d
docker compose --env-file .env -f infra/compose.yaml ps
```

Check each service once it has started.

```sh
docker compose --env-file .env -f infra/compose.yaml exec -T postgres pg_isready -U momentra -d momentra
curl --fail http://127.0.0.1:6333/collections
docker compose --env-file .env -f infra/compose.yaml exec -T redis redis-cli PING
```

To stop the services while keeping their data volumes:

```sh
docker compose --env-file .env -f infra/compose.yaml down
```

## 5. Run checks and build

```sh
pnpm check
```

This runs formatting, lint, type checks, builds, and the foundation tests. To run just the tests or rebuild the apps, use `pnpm test` or `pnpm build`.

The synthetic retrieval fixture check makes no provider calls:

```sh
pnpm --filter @momentra/api eval:fixtures
```

After setting the embedding variables in the root `.env`, explicitly run the dense baseline evaluation when you want to use free-tier quota:

```sh
pnpm --filter @momentra/api eval:retrieval
```

The latter writes an ignored `apps/api/retrieval-eval-report.json` with dense and hybrid recall@5, MRR, latency, and owner-isolation probes for synthetic queries. It does not require Qdrant or PostgreSQL. Confirm the Google project is eligible for the Gemini free tier before running it.

## Phase 1B.1 PostgreSQL setup

Start PostgreSQL using the Compose commands above. Set `DATABASE_URL` in the root `.env` to a PostgreSQL connection URL in this format:

```text
postgresql://momentra:<url-encoded-local-password>@127.0.0.1:5432/momentra?schema=public
```

Replace the placeholder with the URL-encoded value of your local `POSTGRES_PASSWORD`. Keep the actual URL in `.env`. URL-encode characters such as `@`, `#`, and `%` if they occur in the password.

Prisma downloads a platform-specific schema engine and checksum from `binaries.prisma.sh` on first use. In a network-restricted environment, allow HTTPS access to that host before building or migrating.

Apply pending migrations, then run the integration tests against the migrated local development database.

```sh
pnpm --filter @momentra/api db:migrate
pnpm --filter @momentra/api test:db
```

For reminders and Calendar, apply migrations after pulling the action tables, then start the API, worker, and web app in separate terminals:

```sh
pnpm --filter @momentra/api db:migrate
pnpm dev:api
pnpm --filter @momentra/api start:worker
pnpm dev:web
```

Open `/app/reminders` to create and confirm a reminder. The worker changes scheduled reminders to due when their time arrives. To use `/app/calendar`, set `GOOGLE_CALENDAR_CALLBACK_URL` and `TOKEN_ENCRYPTION_KEY` in the root `.env`, enable the Google Calendar API in the same Google Cloud project as login, and add the callback URI to its OAuth client. Connect from the Calendar workspace, review an event proposal, and confirm it. The worker syncs pending events to the primary Google Calendar. The `calendar.events` scope may require consent-screen configuration in Google Cloud.

The database tests use synthetic users and roll back their fixtures. Point `DATABASE_URL` at local development data when running them. If you change the Prisma schema during development, run `pnpm --filter @momentra/api db:generate` to refresh the client. API build and type-check commands also generate it automatically. The web starter and API health endpoints require no running database.

## Phase 1C text capture

Set `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_LOGIN_CALLBACK_URL`, and `WEB_ORIGIN` in the ignored root `.env`. Use the same hostname (`localhost` or `127.0.0.1`) for the web origin, API URL, and Google callback so browser cookies work. Start the local PostgreSQL and Redis services, apply migrations, then start the API, worker, and web app in separate terminals:

```sh
pnpm --filter @momentra/api db:migrate
pnpm dev:api
pnpm --filter @momentra/api start:worker
pnpm dev:web
```

The web app's `/login` page starts Google sign-in and redirects to `/app/memories`, where authenticated users can save, edit, and delete text memories. The optional `VITE_API_BASE_URL` defaults to `http://localhost:3000/api/v1`. The memory list displays indexing status. Outbox events are sent to the indexing queue. Without an enabled embedding adapter, status remains pending; no AI credentials are needed to save text memories.

## Phase 1D AI settings

The worker indexes text only when `AI_EMBEDDING_PROVIDER`, `AI_EMBEDDING_MODEL`, `AI_EMBEDDING_API_KEY`, `AI_EMBEDDING_DIMENSION`, and `QDRANT_COLLECTION` are set. The Ask screen also needs `AI_GENERATION_PROVIDER`, `AI_GENERATION_MODEL`, and `AI_GENERATION_API_KEY`. The first supported provider value is `google`; embedding and generation are selected independently through the adapter registry. Keep real API keys only in the ignored `.env` file. Choose model IDs available on your own free-tier project, and do not enable billing or a paid fallback for Phase 1. A new embedding model or dimension needs a new Qdrant collection and a reindex; changing only a model name against an existing collection is unsafe.

The template suggests `gemini-3.5-flash-lite` for generation, `gemini-3.1-flash-lite` as its optional fallback, and `gemini-embedding-001` at 3072 dimensions. Review your project's current free quota before enabling calls. `AI_GENERATION_FALLBACK_MODELS` accepts a comma-separated list of up to two alternatives; the total of primary and alternatives is capped at three. Generation falls back for model unavailable, rate-limit, server, and timeout errors. Authentication and malformed-request errors do not trigger another model. The server returns a 503 response when every configured generation model is unavailable. The free tier may use submitted content to improve Google's products, so use synthetic memories until you have reviewed the provider terms for your data.

The embedding model, output dimensions, and provider are stored as Qdrant collection metadata and checked before indexing or search. Change `QDRANT_COLLECTION` when changing any of these values; the new collection then needs a full reindex before semantic retrieval works. A reindex command is not yet available. Generation model changes do not require reindexing.

Run `pnpm --filter @momentra/api db:migrate` after pulling the conversation migration. The worker uses the configured embedding adapter to index queued text memories, and `/app/ask` uses the configured generation adapter for source-linked answers. AI requests are disabled when required settings are missing. The current message response is JSON; streaming SSE, automated reindex reconciliation, and provider smoke tests are still pending. Database, Redis, and Qdrant integration tests require running local services.
