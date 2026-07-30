const express = require("express");
const { requireJoinTicket } = require("../../common/middleware/join-ticket");
const AppError = require("../../common/errors/app-error");
const prisma = require("../../lib/prisma");
const { resolveMeetingHostUuid } = require("../../lib/meeting-host");
const { parseSessionRequestUuid } = require("../../lib/whiteboard-archive-path");
const { getRoomSnapshot, flushRoomSnapshot } = require("./rooms");
const {
  presignMeetingMediaUpload,
  confirmMeetingMediaUpload,
  getMeetingMediaAsset
} = require("./media-upload");

const router = express.Router();

async function loadMeetingForTicket(req) {
  const meeting = await prisma.meeting.findUnique({
    where: { uuid: req.joinTicket.meetingUuid },
    include: { participants: true }
  });
  if (!meeting) {
    throw new AppError("Meeting not found", 404);
  }
  return meeting;
}

function isHostForTicket(meeting, ticket) {
  const participant = meeting.participants.find((row) => row.userUuid === ticket.userUuid);
  const ticketSaysHost = String(ticket?.role || "").toUpperCase() === "HOST";
  const rosterSaysHost = String(participant?.role || "").toUpperCase() === "HOST";
  return ticketSaysHost || rosterSaysHost;
}

/**
 * Current whiteboard elements for export before meeting end.
 * GET /api/v1/whiteboard/snapshot
 */
router.get("/snapshot", requireJoinTicket, async (req, res, next) => {
  try {
    const meeting = await loadMeetingForTicket(req);
    flushRoomSnapshot(meeting.uuid);
    const snapshot = getRoomSnapshot(meeting.uuid);
    const sessionRequestUuid = parseSessionRequestUuid(meeting.sourceRef);

    return res.success({
      message: "Whiteboard snapshot",
      data: {
        meetingUuid: meeting.uuid,
        sessionRequestUuid,
        elements: Array.isArray(snapshot?.elements) ? snapshot.elements : [],
        savedAt: snapshot?.savedAt ?? null
      }
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * Presign a live-session media upload (chat images, etc.) via skyprep-media-api.
 * POST /api/v1/whiteboard/assets/presign
 */
router.post("/assets/presign", requireJoinTicket, async (req, res, next) => {
  try {
    const meeting = await loadMeetingForTicket(req);
    const mimeType = String(req.body?.mimeType || "").trim();
    const fileName = String(req.body?.fileName || "upload").trim();
    const byteSize = Number(req.body?.byteSize);

    if (!mimeType) throw new AppError("mimeType is required", 400, { field: "mimeType" });
    if (!Number.isFinite(byteSize) || byteSize < 1) {
      throw new AppError("byteSize is required", 400, { field: "byteSize" });
    }

    const ownerUserUuid = resolveMeetingHostUuid(meeting) ?? req.joinTicket.userUuid;
    const requestedPurpose = String(req.body?.purpose || "live_session_media").trim().toLowerCase();
    const purpose =
      requestedPurpose === "teacher_drive" ? "teacher_drive" : "live_session_media";

    if (purpose === "teacher_drive") {
      if (!isHostForTicket(meeting, req.joinTicket)) {
        throw new AppError("Only the host can archive whiteboard files", 403, {
          code: "HOST_REQUIRED"
        });
      }
    }

    const sessionRequestUuid = parseSessionRequestUuid(meeting.sourceRef);
    const scope =
      purpose === "teacher_drive"
        ? sessionRequestUuid || meeting.uuid
        : req.body?.scope ?? undefined;

    const data = await presignMeetingMediaUpload({
      meeting,
      uploadedBy: req.joinTicket.userUuid,
      ownerUserUuid,
      mimeType,
      fileName,
      byteSize,
      purpose,
      scope
    });

    return res.success({
      message: "Upload URL created",
      data,
      statusCode: 201
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * Confirm a live-session media upload.
 * POST /api/v1/whiteboard/assets/:uuid/confirm
 */
router.post("/assets/:uuid/confirm", requireJoinTicket, async (req, res, next) => {
  try {
    await loadMeetingForTicket(req);
    const asset = await confirmMeetingMediaUpload(String(req.params.uuid || "").trim());
    return res.success({
      message: "Upload confirmed",
      data: { asset }
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * Resolve a media asset URL (redirect to CDN/SAS read URL).
 * GET /api/v1/whiteboard/assets/:uuid
 */
router.get("/assets/:uuid", async (req, res, next) => {
  try {
    const asset = await getMeetingMediaAsset(String(req.params.uuid || "").trim());
    if (!asset?.publicUrl) {
      throw new AppError("Asset is not ready", 404);
    }
    res.setHeader("Cache-Control", "public, max-age=86400");
    return res.redirect(302, asset.publicUrl);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
