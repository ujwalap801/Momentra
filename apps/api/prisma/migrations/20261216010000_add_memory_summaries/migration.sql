CREATE TYPE "SummaryPeriod" AS ENUM ('WEEK', 'MONTH');
CREATE TYPE "SummaryStatus" AS ENUM ('PENDING', 'READY', 'FAILED');
CREATE TABLE "memory_summaries" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "period" "SummaryPeriod" NOT NULL,
  "period_start" DATE NOT NULL,
  "period_end" DATE NOT NULL,
  "content" TEXT NOT NULL DEFAULT '',
  "source_versions" JSONB NOT NULL DEFAULT '[]',
  "status" "SummaryStatus" NOT NULL DEFAULT 'PENDING',
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "memory_summaries_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "memory_summaries_user_id_period_period_start_key" ON "memory_summaries"("user_id", "period", "period_start");
CREATE INDEX "memory_summaries_user_id_created_at_idx" ON "memory_summaries"("user_id", "created_at");
ALTER TABLE "memory_summaries" ADD CONSTRAINT "memory_summaries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
