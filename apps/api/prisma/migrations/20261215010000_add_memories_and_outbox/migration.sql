CREATE TYPE "MemoryKind" AS ENUM ('TEXT', 'VOICE');
CREATE TYPE "IndexStatus" AS ENUM ('PENDING', 'INDEXED', 'FAILED');
CREATE TYPE "OutboxStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');
CREATE TABLE "memories" ("id" UUID NOT NULL, "user_id" UUID NOT NULL, "kind" "MemoryKind" NOT NULL DEFAULT 'TEXT', "content" TEXT NOT NULL, "occurred_at" TIMESTAMPTZ(3), "local_date" DATE, "version" INTEGER NOT NULL DEFAULT 1, "index_status" "IndexStatus" NOT NULL DEFAULT 'PENDING', "deleted_at" TIMESTAMPTZ(3), "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ(3) NOT NULL, CONSTRAINT "memories_pkey" PRIMARY KEY ("id"));
CREATE TABLE "outbox_events" ("id" UUID NOT NULL, "user_id" UUID NOT NULL, "type" TEXT NOT NULL, "payload" JSONB NOT NULL, "status" "OutboxStatus" NOT NULL DEFAULT 'PENDING', "attempts" INTEGER NOT NULL DEFAULT 0, "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ(3) NOT NULL, CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id"));
CREATE INDEX "memories_user_id_occurred_at_idx" ON "memories"("user_id", "occurred_at");
CREATE INDEX "outbox_events_status_created_at_idx" ON "outbox_events"("status", "created_at");
ALTER TABLE "memories" ADD CONSTRAINT "memories_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "outbox_events" ADD CONSTRAINT "outbox_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
