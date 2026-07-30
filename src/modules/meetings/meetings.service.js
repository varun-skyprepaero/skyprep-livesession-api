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
const {
  SESSION_BASE_MS,
  SESSION_EXTENSION_MS,
  SESSION_EXTRA_EXTENSION_OPTIONS,
  buildSessionLimits,
  assertSessionTimeAvailable
} = require("../../lib/session-duration");
const { archiveWhiteboardForMeeting } = require("../whiteboard/archive");

const VALID_ROLES = new Set(["HOST", "PARTICIPANT"]);

const CLIENT_EVENT_TYPES = new Set([
  "LEAVE",
  "HAND_RAISED",
  "HAND_LOWERED",
  "WHITEBOARD_OPENED",
  "WHITEBOARD_CLOSED",
  "SCREEN_SHARE_STARTED",
  "SCREEN_SHARE_STOPPED",
  "MEETING_ENDED"
]);

function mapMeetingEvent(event) {
  if (!event) return null;
  return {
    uuid: event.uuid,
    eventType: event.eventType,
    userUuid: event.userUuid ?? null,
    displayName: event.displayName ?? null,
    payload: event.payload ?? null,
    occurredAt: event.occurredAt?.toISOString?.() ?? null
  };
}

/**
 * @param {number} meetingId
 * @param {string} eventType
 * @param {{ userUuid?: string | null, displayName?: string | null, payload?: object | null, occurredAt?: Date | string | null }} [meta]
 */
async function recordMeetingEvent(meetingId, eventType, meta = {}) {
  const occurredAt =
    meta.occurredAt instanceof Date
      ? meta.occurredAt
      : typeof meta.occurredAt === "string"
        ? new Date(meta.occurredAt)
        : new Date();
  const safeOccurredAt = Number.isNaN(occurredAt.getTime()) ? new Date() : occurredAt;

  const row = await prisma.meetingEvent.create({
    data: {
      meetingId,
      eventType,
      userUuid:
        typeof meta.userUuid === "string" && meta.userUuid.trim()
          ? meta.userUuid.trim().slice(0, 120)
          : null,
      displayName:
        typeof meta.displayName === "string" && meta.displayName.trim()
          ? meta.displayName.trim().slice(0, 200)
          : null,
      payload: meta.payload ?? undefined,
      occurredAt: safeOccurredAt
    }
  });
  return mapMeetingEvent(row);
}

/**
 * Record an event once per meeting (used for MEETING_ENDED).
 * @param {number} meetingId
 * @param {string} eventType
 * @param {{ userUuid?: string | null, displayName?: string | null, payload?: object | null, occurredAt?: Date | string | null }} [meta]
 */
async function recordMeetingEventOnce(meetingId, eventType, meta = {}) {
  const existing = await prisma.meetingEvent.findFirst({
    where: { meetingId, eventType },
    orderBy: { occurredAt: "desc" }
  });
  if (existing) return mapMeetingEvent(existing);
  return recordMeetingEvent(meetingId, eventType, meta);
}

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
    liveStartedAt: meeting.liveStartedAt?.toISOString?.() ?? null,
    hardEndAt: meeting.hardEndAt?.toISOString?.() ?? null,
    sessionExtended: Boolean(meeting.sessionExtended),
    sessionLimits: buildSessionLimits(meeting),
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
    if (existing.status === "ENDED" || existing.status === "CANCELLED") {
      throw new AppError("This live class has ended and cannot be rejoined", 409, {
        code: "MEETING_ENDED",
        status: existing.status
      });
    }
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
    throw new AppError("This live class has ended and cannot be rejoined", 409, {
      code: "MEETING_ENDED",
      status: meeting.status
    });
  }

  if (meeting.status === "LIVE") {
    assertSessionTimeAvailable(meeting);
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

  let activeMeeting = meeting;
  if (meeting.status === "SCHEDULED" || !meeting.liveStartedAt) {
    const liveStartedAt = meeting.liveStartedAt || new Date();
    activeMeeting = await prisma.meeting.update({
      where: { id: meeting.id },
      data: {
        status: "LIVE",
        ...(meeting.liveStartedAt ? {} : { liveStartedAt }),
        ...(meeting.hardEndAt
          ? {}
          : { hardEndAt: new Date(liveStartedAt.getTime() + SESSION_BASE_MS) })
      },
      include: { participants: true }
    });
  }

  const recentJoin = await prisma.meetingEvent.findFirst({
    where: {
      meetingId: activeMeeting.id,
      eventType: "JOIN",
      userUuid: participant.userUuid,
      occurredAt: { gte: new Date(Date.now() - 60_000) }
    },
    orderBy: { occurredAt: "desc" }
  });

  if (!recentJoin) {
    await recordMeetingEvent(activeMeeting.id, "JOIN", {
      userUuid: participant.userUuid,
      displayName: ticket.displayName || participant.displayName || null,
      payload: { role: participant.role }
    });
  }

  return {
    meeting: mapMeeting(activeMeeting),
    sessionLimits: buildSessionLimits(activeMeeting),
    me: {
      userUuid: participant.userUuid,
      role: participant.role,
      displayName: ticket.displayName || participant.displayName || null
    },
    whiteboard: {
      enabled: true,
      roomId: activeMeeting.uuid,
      // Client builds ws URL from api origin + this path; ticket/sessionId added client-side.
      connectPath: `/api/${env.api.version}/whiteboard/connect/${activeMeeting.uuid}`,
      assetPath: `/api/${env.api.version}/whiteboard/assets`
    },
    ...credentials
  };
}

/**
 * @param {string} uuid
 * @param {{ userUuid?: string | null, displayName?: string | null }} [endedBy]
 */
async function endMeeting(uuid, endedBy = {}) {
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

    const endedAt = new Date();
    let whiteboardArchive = null;
    try {
      whiteboardArchive = await archiveWhiteboardForMeeting(meeting, {
        endedAt,
        endedBy: {
          userUuid: endedBy.userUuid ?? null,
          displayName: endedBy.displayName ?? null
        },
        previewMediaUuid: endedBy.previewMediaUuid ?? null,
        previewPngBase64: endedBy.previewPngBase64 ?? null
      });
    } catch (err) {
      console.warn("[meetings] whiteboard archive failed:", err?.message || err);
    }

    const nextProviderMeta =
      whiteboardArchive && typeof meeting.providerMeta === "object" && meeting.providerMeta
        ? { ...meeting.providerMeta, whiteboardArchive }
        : whiteboardArchive
          ? { ...(meeting.providerMeta ?? {}), whiteboardArchive }
          : meeting.providerMeta ?? undefined;

    const updated = await prisma.meeting.update({
      where: { id: meeting.id },
      data: {
        status: "ENDED",
        ...(nextProviderMeta !== undefined ? { providerMeta: nextProviderMeta } : {})
      },
      include: { participants: true }
    });
    await recordMeetingEventOnce(meeting.id, "MEETING_ENDED", {
      userUuid: endedBy.userUuid ?? null,
      displayName: endedBy.displayName ?? null,
      payload: {
        participantCount: meeting.participants?.length ?? 0,
        source: "server",
        ...(whiteboardArchive ? { whiteboardArchive } : {})
      }
    });
    return mapMeeting(updated);
  }

  return mapMeeting(meeting);
}

/**
 * End a live meeting when the acting user is the session host (join ticket).
 * @param {string} uuid
 * @param {{ meetingUuid: string, userUuid: string, role?: string | null, displayName?: string | null }} ticket
 * @param {{ whiteboardPreviewMediaUuid?: string | null, whiteboardPreviewPngBase64?: string | null }} [options]
 */
async function endMeetingAsHost(uuid, ticket, options = {}) {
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

  return endMeeting(uuid, {
    userUuid: ticket.userUuid,
    displayName: ticket.displayName || participant.displayName || null,
    previewMediaUuid: options.whiteboardPreviewMediaUuid ?? null,
    previewPngBase64: options.whiteboardPreviewPngBase64 ?? null
  });
}

/**
 * Host extends a live session at the 90-minute base limit (30 min) or again at the hard limit.
 * @param {string} uuid
 * @param {{ meetingUuid: string, userUuid: string, role?: string | null, displayName?: string | null }} ticket
 * @param {{ minutes?: number | null }} [options]
 */
async function extendSession(uuid, ticket, options = {}) {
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
  if (meeting.status !== "LIVE") {
    throw new AppError("Only live sessions can be extended", 409, { status: meeting.status });
  }
  if (!meeting.liveStartedAt) {
    throw new AppError("Session timer has not started yet", 409, { code: "SESSION_NOT_STARTED" });
  }

  const limits = buildSessionLimits(meeting);
  if (limits.expired && !limits.canExtend) {
    throw new AppError("This live class has reached its time limit", 409, {
      code: "SESSION_TIME_EXPIRED"
    });
  }
  if (!limits.canExtend && !limits.atBaseLimit && !limits.atHardLimit) {
    throw new AppError(
      "Session extension is available in the last 15 minutes before the current time limit",
      403,
      { code: "SESSION_EXTEND_TOO_EARLY", hardEndAt: limits.hardEndAt }
    );
  }

  const participant = meeting.participants.find((p) => p.userUuid === ticket.userUuid);
  if (!participant) {
    throw new AppError("You are not allowed to extend this meeting", 403, {
      code: "NOT_ON_ALLOWLIST"
    });
  }

  const ticketSaysHost = String(ticket.role || "").toUpperCase() === "HOST";
  const rosterSaysHost = String(participant.role || "").toUpperCase() === "HOST";
  if (!ticketSaysHost && !rosterSaysHost) {
    throw new AppError("Only the host can extend the session", 403, {
      code: "HOST_REQUIRED"
    });
  }

  const requestedMinutes = Number(options.minutes);
  const allowedOptions = limits.extensionOptions?.length
    ? limits.extensionOptions
    : limits.extendPhase === "hard"
      ? SESSION_EXTRA_EXTENSION_OPTIONS
      : [30];
  const minutes = Number.isFinite(requestedMinutes)
    ? requestedMinutes
    : allowedOptions[0] || 30;

  if (!allowedOptions.includes(minutes)) {
    throw new AppError("Invalid extension duration", 400, {
      code: "SESSION_EXTEND_INVALID_MINUTES",
      allowedOptions
    });
  }

  const startedMs = meeting.liveStartedAt.getTime();
  const baseEndMs = startedMs + SESSION_BASE_MS;
  const currentHardMs =
    meeting.hardEndAt instanceof Date && !Number.isNaN(meeting.hardEndAt.getTime())
      ? meeting.hardEndAt.getTime()
      : baseEndMs;
  const newHardEndMs = meeting.sessionExtended
    ? currentHardMs + minutes * 60 * 1000
    : baseEndMs + SESSION_EXTENSION_MS;

  const updated = await prisma.meeting.update({
    where: { id: meeting.id },
    data: {
      sessionExtended: true,
      hardEndAt: new Date(newHardEndMs)
    },
    include: { participants: true }
  });

  const nextLimits = buildSessionLimits(updated);
  await recordMeetingEvent(updated.id, "SESSION_EXTENDED", {
    userUuid: ticket.userUuid,
    displayName: ticket.displayName || participant.displayName || null,
    payload: {
      minutes,
      hardEndAt: nextLimits.hardEndAt,
      extendPhase: limits.extendPhase || (meeting.sessionExtended ? "hard" : "base")
    }
  });

  return {
    meeting: mapMeeting(updated),
    sessionLimits: nextLimits,
    extensionMinutes: minutes
  };
}

async function getMeetingBySource(sourceSystem, sourceRef) {
  const system = typeof sourceSystem === "string" ? sourceSystem.trim() : "";
  const ref = typeof sourceRef === "string" ? sourceRef.trim() : "";
  if (!system || !ref) {
    throw new AppError("sourceSystem and sourceRef are required", 400);
  }

  const meeting = await prisma.meeting.findUnique({
    where: {
      sourceSystem_sourceRef: { sourceSystem: system, sourceRef: ref }
    },
    include: { participants: true }
  });
  if (!meeting) {
    throw new AppError("Meeting not found", 404);
  }
  return mapMeeting(meeting);
}

async function listMeetingEvents(meetingUuid) {
  const meeting = await prisma.meeting.findUnique({
    where: { uuid: meetingUuid },
    select: { id: true }
  });
  if (!meeting) {
    throw new AppError("Meeting not found", 404);
  }

  const events = await prisma.meetingEvent.findMany({
    where: { meetingId: meeting.id },
    orderBy: { occurredAt: "asc" }
  });
  return events.map(mapMeetingEvent);
}

/**
 * @param {string} meetingUuid
 * @param {{ userUuid: string, displayName?: string | null, role?: string | null }} ticket
 * @param {{ eventType: string, displayName?: string | null, payload?: object | null, occurredAt?: string | null }} body
 */
async function recordClientMeetingEvent(meetingUuid, ticket, body) {
  if (ticket.meetingUuid && ticket.meetingUuid !== meetingUuid) {
    throw new AppError("Join ticket does not match meeting", 403, {
      code: "JOIN_TICKET_MISMATCH"
    });
  }

  const eventType = String(body?.eventType || "").toUpperCase();
  if (!CLIENT_EVENT_TYPES.has(eventType)) {
    throw new AppError("Invalid event type", 400, { field: "eventType" });
  }

  const meeting = await prisma.meeting.findUnique({
    where: { uuid: meetingUuid },
    include: { participants: true }
  });
  if (!meeting) {
    throw new AppError("Meeting not found", 404);
  }

  const participant = meeting.participants.find((p) => p.userUuid === ticket.userUuid);
  if (!participant) {
    throw new AppError("You are not allowed to report events for this meeting", 403, {
      code: "NOT_ON_ALLOWLIST"
    });
  }

  if (eventType === "MEETING_ENDED") {
    const ticketSaysHost = String(ticket.role || "").toUpperCase() === "HOST";
    const rosterSaysHost = String(participant.role || "").toUpperCase() === "HOST";
    if (!ticketSaysHost && !rosterSaysHost) {
      throw new AppError("Only the host can end the meeting", 403, {
        code: "HOST_REQUIRED"
      });
    }

    const displayName =
      typeof body?.displayName === "string" && body.displayName.trim()
        ? body.displayName.trim().slice(0, 200)
        : ticket.displayName || participant.displayName || null;

    return recordMeetingEventOnce(meeting.id, "MEETING_ENDED", {
      userUuid: ticket.userUuid,
      displayName,
      payload: {
        ...(body?.payload && typeof body.payload === "object" ? body.payload : {}),
        source: "client"
      },
      occurredAt: body?.occurredAt || null
    });
  }

  if (meeting.status === "ENDED" || meeting.status === "CANCELLED") {
    throw new AppError("Meeting is no longer active", 409, { status: meeting.status });
  }

  if (meeting.status === "LIVE") {
    assertSessionTimeAvailable(meeting);
  }

  const displayName =
    typeof body?.displayName === "string" && body.displayName.trim()
      ? body.displayName.trim().slice(0, 200)
      : ticket.displayName || participant.displayName || null;

  return recordMeetingEvent(meeting.id, eventType, {
    userUuid: ticket.userUuid,
    displayName,
    payload: body?.payload && typeof body.payload === "object" ? body.payload : null,
    occurredAt: body?.occurredAt || null
  });
}

module.exports = {
  createMeeting,
  getMeetingByUuid,
  getMeetingBySource,
  joinMeeting,
  endMeeting,
  endMeetingAsHost,
  extendSession,
  listMeetingEvents,
  recordClientMeetingEvent,
  mapMeeting
};
