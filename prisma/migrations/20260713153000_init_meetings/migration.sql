-- CreateEnum
CREATE TYPE "LiveProvider" AS ENUM ('AGORA', 'LIVEKIT');

-- CreateEnum
CREATE TYPE "MeetingStatus" AS ENUM ('SCHEDULED', 'LIVE', 'ENDED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ParticipantRole" AS ENUM ('HOST', 'PARTICIPANT');

-- CreateTable
CREATE TABLE "Meeting" (
    "id" SERIAL NOT NULL,
    "uuid" TEXT NOT NULL,
    "featureKey" TEXT NOT NULL,
    "provider" "LiveProvider" NOT NULL,
    "externalRoomId" TEXT NOT NULL,
    "title" TEXT,
    "scheduledAt" TIMESTAMP(3),
    "status" "MeetingStatus" NOT NULL DEFAULT 'SCHEDULED',
    "sourceSystem" TEXT NOT NULL,
    "sourceRef" TEXT NOT NULL,
    "joinPath" TEXT,
    "providerMeta" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Meeting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Participant" (
    "id" SERIAL NOT NULL,
    "meetingId" INTEGER NOT NULL,
    "userUuid" TEXT NOT NULL,
    "role" "ParticipantRole" NOT NULL,
    "displayName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Participant_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Meeting_uuid_key" ON "Meeting"("uuid");

-- CreateIndex
CREATE INDEX "Meeting_featureKey_idx" ON "Meeting"("featureKey");

-- CreateIndex
CREATE INDEX "Meeting_status_idx" ON "Meeting"("status");

-- CreateIndex
CREATE INDEX "Meeting_scheduledAt_idx" ON "Meeting"("scheduledAt");

-- CreateIndex
CREATE UNIQUE INDEX "Meeting_sourceSystem_sourceRef_key" ON "Meeting"("sourceSystem", "sourceRef");

-- CreateIndex
CREATE INDEX "Participant_userUuid_idx" ON "Participant"("userUuid");

-- CreateIndex
CREATE UNIQUE INDEX "Participant_meetingId_userUuid_key" ON "Participant"("meetingId", "userUuid");

-- AddForeignKey
ALTER TABLE "Participant" ADD CONSTRAINT "Participant_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "Meeting"("id") ON DELETE CASCADE ON UPDATE CASCADE;
