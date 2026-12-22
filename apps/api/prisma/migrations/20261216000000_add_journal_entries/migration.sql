CREATE UNIQUE INDEX "memories_id_user_id_key" ON "memories"("id", "user_id");
CREATE TABLE "journal_entries" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "memory_id" UUID NOT NULL,
  "journal_date" DATE NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "journal_entries_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "journal_entries_memory_id_key" ON "journal_entries"("memory_id");
CREATE UNIQUE INDEX "journal_entries_memory_id_user_id_key" ON "journal_entries"("memory_id", "user_id");
CREATE UNIQUE INDEX "journal_entries_user_id_journal_date_key" ON "journal_entries"("user_id", "journal_date");
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_memory_id_user_id_fkey" FOREIGN KEY ("memory_id", "user_id") REFERENCES "memories"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;
