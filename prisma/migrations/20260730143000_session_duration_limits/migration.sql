-- AlterTable
ALTER TABLE "Meeting" ADD COLUMN "liveStartedAt" TIMESTAMP(3),
ADD COLUMN "sessionExtended" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "Meeting_liveStartedAt_idx" ON "Meeting"("liveStartedAt");

-- AlterEnum
ALTER TYPE "MeetingEventType" ADD VALUE 'SESSION_EXTENDED';
