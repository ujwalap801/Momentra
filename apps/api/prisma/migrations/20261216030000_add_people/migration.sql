CREATE TYPE "RelationshipType" AS ENUM ('PARENT', 'CHILD', 'PARTNER', 'SIBLING', 'FRIEND', 'OTHER');
CREATE TYPE "ImportantDateKind" AS ENUM ('BIRTHDAY', 'ANNIVERSARY');
CREATE TABLE "people" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "request_id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "notes" TEXT NOT NULL DEFAULT '',
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "people_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "person_relationships" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "from_person_id" UUID NOT NULL,
  "to_person_id" UUID NOT NULL,
  "type" "RelationshipType" NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "person_relationships_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "person_relationships_no_self" CHECK ("from_person_id" <> "to_person_id")
);
CREATE TABLE "important_dates" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "person_id" UUID NOT NULL,
  "kind" "ImportantDateKind" NOT NULL,
  "month" INTEGER NOT NULL,
  "day" INTEGER NOT NULL,
  "year" INTEGER,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "important_dates_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "important_dates_month_valid" CHECK ("month" BETWEEN 1 AND 12),
  CONSTRAINT "important_dates_day_valid" CHECK ("day" BETWEEN 1 AND 31),
  CONSTRAINT "important_dates_year_valid" CHECK ("year" IS NULL OR "year" BETWEEN 1 AND 9999)
);
CREATE UNIQUE INDEX "people_id_user_id_key" ON "people"("id", "user_id");
CREATE UNIQUE INDEX "people_user_id_request_id_key" ON "people"("user_id", "request_id");
CREATE INDEX "people_user_id_name_idx" ON "people"("user_id", "name");
CREATE UNIQUE INDEX "person_relationships_user_id_from_person_id_to_person_id_type_key" ON "person_relationships"("user_id", "from_person_id", "to_person_id", "type");
CREATE INDEX "person_relationships_user_id_to_person_id_idx" ON "person_relationships"("user_id", "to_person_id");
CREATE UNIQUE INDEX "important_dates_user_id_person_id_kind_month_day_key" ON "important_dates"("user_id", "person_id", "kind", "month", "day");
CREATE INDEX "important_dates_user_id_month_day_idx" ON "important_dates"("user_id", "month", "day");
ALTER TABLE "people" ADD CONSTRAINT "people_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "person_relationships" ADD CONSTRAINT "person_relationships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "person_relationships" ADD CONSTRAINT "person_relationships_from_person_id_user_id_fkey" FOREIGN KEY ("from_person_id", "user_id") REFERENCES "people"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "person_relationships" ADD CONSTRAINT "person_relationships_to_person_id_user_id_fkey" FOREIGN KEY ("to_person_id", "user_id") REFERENCES "people"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "important_dates" ADD CONSTRAINT "important_dates_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "important_dates" ADD CONSTRAINT "important_dates_person_id_user_id_fkey" FOREIGN KEY ("person_id", "user_id") REFERENCES "people"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;
