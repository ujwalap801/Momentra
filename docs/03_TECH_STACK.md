# Tech Stack

Status: architecture baseline; confirmed decisions in 03_TECH_STACK.md; other details are proposed until validated.

## Confirmed decisions
PostgreSQL (source of truth), Qdrant (derived search index), NestJS + TypeScript, Node.js 22, custom RAG with Vercel AI SDK, provider-independent AI, free AI tiers only, new monorepo, Vercel frontend + cloud backend, Phase 1 scope in product requirements.

## Proposed defaults
React/Vite/TypeScript, Tailwind/shadcn, Prisma, Redis/BullMQ, Cloudinary private media, Google OAuth/JWT HttpOnly cookies, REST/SSE, Zod for AI output, Swagger, Brevo (optional email), pnpm workspaces, Pino, Jest/Supertest, Vitest/Playwright, Docker Compose, GitHub Actions.

## Tradeoffs
PostgreSQL handles relationships and exact queries; Qdrant provides dedicated retrieval infrastructure and learning value but introduces synchronization. PostgreSQL + pgvector would reduce infrastructure; not selected. Modular monolith avoids distributed business services while workers scale independently.

## Open decisions
LLM, embedding and transcription models; backend hosting and storage plan; actual free quotas and privacy terms. Validate compatibility against official docs during setup. No paid fallback without approval; disable unavailable functionality gracefully.
