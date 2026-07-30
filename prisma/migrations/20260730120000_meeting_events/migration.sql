-- CreateEnum
CREATE TYPE "MeetingEventType" AS ENUM (
  'JOIN',
  'LEAVE',
  'HAND_RAISED',
  'HAND_LOWERED',
  'WHITEBOARD_OPENED',
  'WHITEBOARD_CLOSED',
  'SCREEN_SHARE_STARTED',
  'SCREEN_SHARE_STOPPED',
  'MEETING_ENDED'
);

-- CreateTable
CREATE TABLE "MeetingEvent" (
    "id" SERIAL NOT NULL,
    "uuid" TEXT NOT NULL,
    "meetingId" INTEGER NOT NULL,
    "eventType" "MeetingEventType" NOT NULL,
    "userUuid" TEXT,
    "displayName" TEXT,
    "payload" JSONB,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MeetingEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MeetingEvent_uuid_key" ON "MeetingEvent"("uuid");

-- CreateIndex
CREATE INDEX "MeetingEvent_meetingId_occurredAt_idx" ON "MeetingEvent"("meetingId", "occurredAt");

-- CreateIndex
CREATE INDEX "MeetingEvent_userUuid_idx" ON "MeetingEvent"("userUuid");

-- AddForeignKey
ALTER TABLE "MeetingEvent" ADD CONSTRAINT "MeetingEvent_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "Meeting"("id") ON DELETE CASCADE ON UPDATE CASCADE;
