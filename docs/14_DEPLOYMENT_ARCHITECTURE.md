# Deployment Architecture

Status: architecture baseline; confirmed decisions in 03_TECH_STACK.md; other details are proposed until validated.

## Environments
Local: Docker Compose for PostgreSQL, Qdrant, Redis; API/worker/web on host or containers. Use named volumes and bind infrastructure ports to loopback. Staging/demo: Vercel frontend, cloud API and long-running worker, reachable managed or self-hosted databases over TLS/private networking where possible.

## Open hosting choice
Free AI budget is confirmed; infrastructure budget and backend provider are not. Verify free hosting supports persistent workers, connections, SSE and scheduled jobs. Sleeping services may delay reminders; disclose limitations. Local Docker demo is fallback if free hosting is insufficient.

## Operations
CI lint/test/build, apply migrations in controlled deployment step, deploy API and worker compatible versions. Configure health checks, backups, restore tests, queue alerts, redacted logs and quota monitoring. Do not expose Qdrant/Redis publicly. Roll back app versions and use forward-compatible migrations.

The initial staging package is in [deployment/README.md](deployment/README.md). It supplies a containerized persistent backend and a Vercel web routing configuration, while the backend host and HTTPS proxy choice remain open.
