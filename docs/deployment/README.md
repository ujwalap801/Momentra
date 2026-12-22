# Staging deployment runbook

This package prepares the Vite web app for Vercel and the API, worker, PostgreSQL, Qdrant, and Redis for one persistent Docker host. The cloud host and TLS reverse proxy are still deployment choices. Do not expose port 3000 or the data services to the public internet without HTTPS and firewall rules.

## Required configuration

Create a private `.env.production` in the repository root on the host, using `.env.example` as the key list. Keep it outside Git and restrict file access. Required values are `POSTGRES_PASSWORD`, `DATABASE_URL` (host `postgres`, database and user `momentra`; URL encode password characters), `NODE_ENV=production`, `WEB_ORIGIN=https://<your-vercel-host>`, `JWT_SECRET`, `TOKEN_ENCRYPTION_KEY`, Google login and Calendar OAuth credentials and callback URLs, Qdrant collection, the enabled AI provider/model/API key/dimension values, and Cloudinary credentials for media. The Compose file supplies `PORT=3000`, `REDIS_URL=redis://redis:6379`, and `QDRANT_URL=http://qdrant:6333` to the containers. `QDRANT_API_KEY` can remain empty with this private local Qdrant service. See [environment variables](../16_ENVIRONMENT_VARIABLES.md) for details. Never put secrets in Vercel's `VITE_` variables.

For Vercel, set **Root Directory** to `apps/web`, **Framework Preset** to Vite, **Build Command** to `pnpm --filter @momentra/web build`, and **Output Directory** to `dist`. Set `VITE_API_BASE_URL=/api/v1` and `API_ORIGIN=https://<public-backend-host>` in every deployed environment. `API_ORIGIN` is the public HTTPS origin only, without `/api/v1` or a trailing slash. The checked-in `vercel.ts` routes `/api/*` through that origin and sends client routes to `index.html`. Vercel evaluates `API_ORIGIN` at build time, so redeploy after changing it. [Vercel documents external rewrites and SPA fallbacks](https://vercel.com/docs/routing/rewrites).

Register Google login and Calendar redirect URIs as `https://<your-vercel-host>/api/v1/auth/google/callback` and `https://<your-vercel-host>/api/v1/integrations/google-calendar/callback`. Use those exact values for `GOOGLE_LOGIN_CALLBACK_URL` and `GOOGLE_CALENDAR_CALLBACK_URL`. Keep `WEB_ORIGIN` on the same Vercel host. This route keeps the browser's cookies on one origin. Verify the OAuth redirect and `Set-Cookie` handling through the deployed rewrite before real-user use.

## Build and start on the host

Run from the repository root with Docker Compose installed. Use a single pinned Git revision for API and worker.

```powershell
docker compose --env-file .env.production -f infra/compose.production.yaml config --quiet
docker compose --env-file .env.production -f infra/compose.production.yaml build api
docker compose --env-file .env.production -f infra/compose.production.yaml up -d postgres redis qdrant
docker compose --env-file .env.production -f infra/compose.production.yaml run --rm api pnpm --filter @momentra/api db:migrate
docker compose --env-file .env.production -f infra/compose.production.yaml up -d api worker
docker compose --env-file .env.production -f infra/compose.production.yaml ps
```

Run migrations once before starting the new application revision. Apply only forward-compatible migrations. Do not use `prisma migrate dev` on the deployment host. The API binds inside its container on all interfaces only in production; Compose publishes it to host loopback at `127.0.0.1:3000`. Configure the chosen HTTPS reverse proxy on the host to forward to that loopback port and preserve the request path, `Host`, `Origin`, `Cookie`, `Set-Cookie`, and streaming responses. Permit public ingress only on HTTPS. PostgreSQL, Qdrant, and Redis have no published host ports in the production Compose file.

## Staging checks

1. On the host, request `http://127.0.0.1:3000/api/v1/health/live`; expect 200. `/api/v1/health/ready` also checks PostgreSQL.
2. At the public Vercel host, request `/api/v1/health/live`; expect JSON, not the Vite HTML shell. Refresh a deep link such as `/app/dashboard`; expect the app shell.
3. Complete Google login, refresh the page, sign out, and reconnect Calendar. Check that cookies are `HttpOnly`, `Secure`, and scoped to the Vercel host. A cross-site mutation should be rejected.
4. With synthetic data, capture a memory, wait for indexing, retrieve it in Ask, create a reminder, and confirm a Calendar action. Restart the worker and confirm queued work resumes.
5. Try a small private PDF and voice recording through the Vercel rewrite. Verify uploads and downloads, including body size and stream timeouts; external rewrite behavior must be proven in staging.
6. Check API and worker logs for errors without exposing personal text or tokens. Test backup and restore on a separate database before real-user data.

## Rollback and remaining release gates

Before each migration, take a PostgreSQL backup and retain the previous application image/revision. If the new version fails, stop API and worker, restore the previous compatible revision, and investigate before any database restore. Do not reverse a migration blindly. Back up Qdrant and persistent Redis volumes as part of the same recovery plan.

The staging proxy, host capacity, Google OAuth consent configuration, live provider quotas, backup retention, monitoring, and account deletion workflow still require validation or implementation. The account export exists, but a complete deletion workflow needs durable cleanup of external media and vectors before database cascade. See [security and privacy](../11_SECURITY_AND_PRIVACY.md). No production readiness claim is made by this runbook.
