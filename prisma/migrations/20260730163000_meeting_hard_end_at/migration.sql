-- AlterTable
ALTER TABLE "Meeting" ADD COLUMN "hardEndAt" TIMESTAMP(3);

-- Backfill from liveStartedAt + duration rules
UPDATE "Meeting"
SET "hardEndAt" = "liveStartedAt" + INTERVAL '120 minutes'
WHERE "liveStartedAt" IS NOT NULL AND "sessionExtended" = true;

UPDATE "Meeting"
SET "hardEndAt" = "liveStartedAt" + INTERVAL '90 minutes'
WHERE "liveStartedAt" IS NOT NULL AND "sessionExtended" = false AND "hardEndAt" IS NULL;

CREATE INDEX "Meeting_hardEndAt_idx" ON "Meeting"("hardEndAt");
