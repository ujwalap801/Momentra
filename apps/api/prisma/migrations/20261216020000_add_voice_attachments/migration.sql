CREATE TYPE "AttachmentStatus" AS ENUM ('PENDING', 'READY', 'FAILED', 'DELETED');
CREATE TABLE "attachments" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "memory_id" UUID NOT NULL,
  "request_id" UUID NOT NULL,
  "asset_id" TEXT NOT NULL,
  "public_id" TEXT NOT NULL,
  "mime" TEXT NOT NULL,
  "status" "AttachmentStatus" NOT NULL DEFAULT 'PENDING',
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "attachments_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "attachments_memory_id_key" ON "attachments"("memory_id");
CREATE UNIQUE INDEX "attachments_asset_id_key" ON "attachments"("asset_id");
CREATE UNIQUE INDEX "attachments_public_id_key" ON "attachments"("public_id");
CREATE UNIQUE INDEX "attachments_memory_id_user_id_key" ON "attachments"("memory_id", "user_id");
CREATE UNIQUE INDEX "attachments_user_id_request_id_key" ON "attachments"("user_id", "request_id");
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_memory_id_user_id_fkey" FOREIGN KEY ("memory_id", "user_id") REFERENCES "memories"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;
