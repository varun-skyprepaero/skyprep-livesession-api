const { randomUUID } = require("crypto");
const prisma = require("../../lib/prisma");
const env = require("../../config/env");
const AppError = require("../../common/errors/app-error");
const {
  resolveProviderName,
  resolveAdapter,
  getAdapterByProvider,
  toPrismaProvider
} = require("../../providers/registry");
const { PRISMA_TO_PROVIDER } = require("../../providers/types");

const VALID_ROLES = new Set(["HOST", "PARTICIPANT"]);

function mapMeeting(meeting) {
  if (!meeting) return null;
  const provider = PRISMA_TO_PROVIDER[meeting.provider] || meeting.provider;
  const joinPath = meeting.joinPath || `/join/${meeting.uuid}`;
  return {
    uuid: meeting.uuid,
    featureKey: meeting.featureKey,
    provider,
    externalRoomId: meeting.externalRoomId,
    title: meeting.title,
    scheduledAt: meeting.scheduledAt?.toISOString?.() ?? null,
    status: meeting.status,
    sourceSystem: meeting.sourceSystem,
    sourceRef: meeting.sourceRef,
    joinPath,
    joinUrl: `${env.livesessionsFrontendUrl}${joinPath}`,
    providerMeta: meeting.providerMeta ?? null,
    participants: (meeting.participants || []).map((p) => ({
      userUuid: p.userUuid,
      role: p.role,
      displayName: p.displayName
    })),
    createdAt: meeting.createdAt?.toISOString?.() ?? null,
    updatedAt: meeting.updatedAt?.toISOString?.() ?? null
  };
}

function normalizeParticipants(participants) {
  if (!Array.isArray(participants) || participants.length === 0) {
    throw new AppError("At least one participant is required", 400, { field: "participants" });
  }

  const seen = new Set();
  return participants.map((p, index) => {
    const userUuid = typeof p?.userUuid === "string" ? p.userUuid.trim() : "";
    if (!userUuid) {
      throw new AppError("participant.userUuid is required", 400, {
        field: `participants[${index}].userUuid`
      });
    }
    if (seen.has(userUuid)) {
      throw new AppError("Duplicate participant userUuid", 400, {
        field: `participants[${index}].userUuid`
      });
    }
    seen.add(userUuid);

    const role = String(p?.role || "PARTICIPANT").toUpperCase();
    if (!VALID_ROLES.has(role)) {
      throw new AppError("participant.role must be HOST or PARTICIPANT", 400, {
        field: `participants[${index}].role`
      });
    }

    return {
      userUuid,
      role,
      displayName:
        typeof p?.displayName === "string" && p.displayName.trim()
          ? p.displayName.trim().slice(0, 200)
          : null
    };
  });
}

/**
 * @param {object} payload
 */
async function createMeeting(payload) {
  const featureKey =
    typeof payload?.featureKey === "string" ? payload.featureKey.trim() : "";
  if (!featureKey) {
    throw new AppError("featureKey is required", 400, { field: "featureKey" });
  }

  const sourceSystem =
    typeof payload?.sourceSystem === "string" ? payload.sourceSystem.trim() : "";
  const sourceRef = typeof payload?.sourceRef === "string" ? payload.sourceRef.trim() : "";
  if (!sourceSystem || !sourceRef) {
    throw new AppError("sourceSystem and sourceRef are required", 400, {
      field: "sourceRef"
    });
  }

  const existing = await prisma.meeting.findUnique({
    where: {
      sourceSystem_sourceRef: { sourceSystem, sourceRef }
    },
    include: { participants: true }
  });
  if (existing) {
    return mapMeeting(existing);
  }

  const participants = normalizeParticipants(payload.participants);
  const providerName = resolveProviderName(featureKey);
  const adapter = resolveAdapter(featureKey);
  const roomId = `skyprep-${featureKey}-${randomUUID().replace(/-/g, "").slice(0, 16)}`;

  let scheduledAt = null;
  if (payload.scheduledAt) {
    scheduledAt = new Date(payload.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime())) {
      throw new AppError("scheduledAt must be a valid ISO datetime", 400, {
        field: "scheduledAt"
      });
    }
  }

  const title =
    typeof payload.title === "string" && payload.title.trim()
      ? payload.title.trim().slice(0, 300)
      : null;

  const room = await adapter.createRoom({
    roomId,
    title,
    scheduledAt
  });

  const meetingUuid = randomUUID();
  const meeting = await prisma.meeting.create({
    data: {
      uuid: meetingUuid,
      featureKey,
      provider: toPrismaProvider(providerName),
      externalRoomId: room.externalRoomId || roomId,
      title,
      scheduledAt,
      status: "SCHEDULED",
      sourceSystem,
      sourceRef,
      joinPath: `/join/${meetingUuid}`,
      providerMeta: room.providerMeta ?? undefined,
      participants: {
        create: participants
      }
    },
    include: { participants: true }
  });

  return mapMeeting(meeting);
}

async function getMeetingByUuid(uuid) {
  const meeting = await prisma.meeting.findUnique({
    where: { uuid },
    include: { participants: true }
  });
  if (!meeting) {
    throw new AppError("Meeting not found", 404);
  }
  return mapMeeting(meeting);
}

/**
 * @param {string} meetingUuid
 * @param {{ userUuid: string, displayName?: string | null }} ticket
 */
async function joinMeeting(meetingUuid, ticket) {
  if (ticket.meetingUuid && ticket.meetingUuid !== meetingUuid) {
    throw new AppError("Join ticket does not match meeting", 403, {
      code: "JOIN_TICKET_MISMATCH"
    });
  }

  const meeting = await prisma.meeting.findUnique({
    where: { uuid: meetingUuid },
    include: { participants: true }
  });
  if (!meeting) {
    throw new AppError("Meeting not found", 404);
  }

  if (meeting.status === "ENDED" || meeting.status === "CANCELLED") {
    throw new AppError("Meeting is no longer joinable", 409, { status: meeting.status });
  }

  const participant = meeting.participants.find((p) => p.userUuid === ticket.userUuid);
  if (!participant) {
    throw new AppError("You are not allowed to join this meeting", 403, {
      code: "NOT_ON_ALLOWLIST"
    });
  }

  const adapter = getAdapterByProvider(meeting.provider);
  const credentials = await adapter.issueJoinToken({
    roomId: meeting.externalRoomId,
    userUuid: participant.userUuid,
    displayName: ticket.displayName || participant.displayName,
    role: participant.role
  });

  if (meeting.status === "SCHEDULED") {
    await prisma.meeting.update({
      where: { id: meeting.id },
      data: { status: "LIVE" }
    });
  }

  return {
    meeting: mapMeeting(meeting),
    me: {
      userUuid: participant.userUuid,
      role: participant.role,
      displayName: ticket.displayName || participant.displayName || null
    },
    whiteboard: {
      enabled: true,
      roomId: meeting.uuid,
      // Client builds ws URL from api origin + this path; ticket/sessionId added client-side.
      connectPath: `/api/${env.api.version}/whiteboard/connect/${meeting.uuid}`,
      assetPath: `/api/${env.api.version}/whiteboard/assets`
    },
    ...credentials
  };
}

async function endMeeting(uuid) {
  const meeting = await prisma.meeting.findUnique({
    where: { uuid },
    include: { participants: true }
  });
  if (!meeting) {
    throw new AppError("Meeting not found", 404);
  }

  if (meeting.status !== "ENDED" && meeting.status !== "CANCELLED") {
    const adapter = getAdapterByProvider(meeting.provider);
    try {
      await adapter.endRoom({ roomId: meeting.externalRoomId });
    } catch (err) {
      console.warn("[meetings] provider endRoom failed:", err?.message || err);
    }

    const updated = await prisma.meeting.update({
      where: { id: meeting.id },
      data: { status: "ENDED" },
      include: { participants: true }
    });
    return mapMeeting(updated);
  }

  return mapMeeting(meeting);
}

/**
 * End a live meeting when the acting user is the session host (join ticket).
 * @param {string} uuid
 * @param {{ meetingUuid: string, userUuid: string, role?: string | null }} ticket
 */
async function endMeetingAsHost(uuid, ticket) {
  if (ticket.meetingUuid && ticket.meetingUuid !== uuid) {
    throw new AppError("Join ticket does not match meeting", 403, {
      code: "JOIN_TICKET_MISMATCH"
    });
  }

  const meeting = await prisma.meeting.findUnique({
    where: { uuid },
    include: { participants: true }
  });
  if (!meeting) {
    throw new AppError("Meeting not found", 404);
  }

  const participant = meeting.participants.find((p) => p.userUuid === ticket.userUuid);
  if (!participant) {
    throw new AppError("You are not allowed to end this meeting", 403, {
      code: "NOT_ON_ALLOWLIST"
    });
  }

  const ticketSaysHost = String(ticket.role || "").toUpperCase() === "HOST";
  const rosterSaysHost = String(participant.role || "").toUpperCase() === "HOST";
  if (!ticketSaysHost && !rosterSaysHost) {
    throw new AppError("Only the host can end the call", 403, {
      code: "HOST_REQUIRED"
    });
  }

  return endMeeting(uuid);
}

module.exports = {
  createMeeting,
  getMeetingByUuid,
  joinMeeting,
  endMeeting,
  endMeetingAsHost,
  mapMeeting
};
