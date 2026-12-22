ALTER TYPE "MemoryKind" ADD VALUE 'DOCUMENT';
ALTER TABLE "attachments" ADD COLUMN "filename" TEXT;
ALTER TABLE "attachments" ADD COLUMN "sha256" TEXT;
