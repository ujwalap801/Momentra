CREATE TYPE "ReminderRecurrence" AS ENUM ('NONE', 'DAILY', 'WEEKLY');
CREATE TYPE "ReminderStatus" AS ENUM ('SCHEDULED', 'DUE', 'COMPLETED', 'CANCELLED');
CREATE TYPE "ActionType" AS ENUM ('CALENDAR_EVENT');
CREATE TYPE "ActionStatus" AS ENUM ('PENDING', 'CONFIRMED', 'EXPIRED');
CREATE TYPE "CalendarEventStatus" AS ENUM ('PENDING', 'SYNCED', 'FAILED');

CREATE TABLE "reminders" (
  "id" UUID NOT NULL, "user_id" UUID NOT NULL, "request_id" UUID NOT NULL,
  "memory_id" UUID, "title" TEXT NOT NULL, "due_at" TIMESTAMPTZ(3) NOT NULL,
  "timezone" TEXT NOT NULL, "recurrence" "ReminderRecurrence" NOT NULL DEFAULT 'NONE',
  "status" "ReminderStatus" NOT NULL DEFAULT 'SCHEDULED',
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "reminders_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "reminders_user_id_request_id_key" ON "reminders"("user_id", "request_id");
CREATE UNIQUE INDEX "reminders_id_user_id_key" ON "reminders"("id", "user_id");
CREATE INDEX "reminders_user_id_status_due_at_idx" ON "reminders"("user_id", "status", "due_at");
ALTER TABLE "reminders" ADD CONSTRAINT "reminders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "reminders" ADD CONSTRAINT "reminders_memory_id_user_id_fkey" FOREIGN KEY ("memory_id", "user_id") REFERENCES "memories"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "action_proposals" (
  "id" UUID NOT NULL, "user_id" UUID NOT NULL, "request_id" UUID NOT NULL,
  "type" "ActionType" NOT NULL, "payload" JSONB NOT NULL,
  "status" "ActionStatus" NOT NULL DEFAULT 'PENDING',
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "action_proposals_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "action_proposals_user_id_request_id_key" ON "action_proposals"("user_id", "request_id");
CREATE INDEX "action_proposals_user_id_status_expires_at_idx" ON "action_proposals"("user_id", "status", "expires_at");
ALTER TABLE "action_proposals" ADD CONSTRAINT "action_proposals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "calendar_events" (
  "id" UUID NOT NULL, "user_id" UUID NOT NULL, "proposal_id" UUID NOT NULL,
  "reminder_id" UUID, "external_id" TEXT NOT NULL, "operation_id" UUID NOT NULL,
  "status" "CalendarEventStatus" NOT NULL DEFAULT 'PENDING', "error" TEXT,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "calendar_events_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "calendar_events_proposal_id_key" ON "calendar_events"("proposal_id");
CREATE UNIQUE INDEX "calendar_events_external_id_key" ON "calendar_events"("external_id");
CREATE UNIQUE INDEX "calendar_events_operation_id_key" ON "calendar_events"("operation_id");
CREATE INDEX "calendar_events_user_id_status_idx" ON "calendar_events"("user_id", "status");
ALTER TABLE "calendar_events" ADD CONSTRAINT "calendar_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "calendar_events" ADD CONSTRAINT "calendar_events_proposal_id_fkey" FOREIGN KEY ("proposal_id") REFERENCES "action_proposals"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "calendar_events" ADD CONSTRAINT "calendar_events_reminder_id_user_id_fkey" FOREIGN KEY ("reminder_id", "user_id") REFERENCES "reminders"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "integration_accounts" (
  "id" UUID NOT NULL, "user_id" UUID NOT NULL, "provider" TEXT NOT NULL,
  "encrypted_tokens" TEXT NOT NULL, "scopes" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "integration_accounts_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "integration_accounts_user_id_provider_key" ON "integration_accounts"("user_id", "provider");
ALTER TABLE "integration_accounts" ADD CONSTRAINT "integration_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
