const { parseSessionRequestUuid } = require("../../lib/whiteboard-archive-path");
const { resolveMeetingHostUuid } = require("../../lib/meeting-host");
const { getRoomSnapshot, flushRoomSnapshot } = require("./rooms");
const { uploadMeetingMediaBuffer, getMeetingMediaAsset } = require("./media-upload");

/**
 * Persist the final whiteboard snapshot to the instructor's cloud drive via skyprep-media-api.
 * Best-effort: returns null when the board is empty.
 *
 * @param {{
 *   uuid?: string | null,
 *   sourceSystem?: string | null,
 *   sourceRef?: string | null,
 *   title?: string | null,
 *   liveStartedAt?: Date | null,
 *   hardEndAt?: Date | null,
 *   participants?: Array<{ role?: string | null, userUuid?: string | null, displayName?: string | null }>,
 * }} meeting
 * @param {{ endedAt?: Date, endedBy?: { userUuid?: string | null, displayName?: string | null }, previewMediaUuid?: string | null, previewPngBase64?: string | null }} [options]
 */
async function archiveWhiteboardForMeeting(meeting, options = {}) {
  if (!meeting?.uuid) return null;

  const endedAt = options.endedAt instanceof Date ? options.endedAt : new Date();
  flushRoomSnapshot(meeting.uuid);
  const snapshot = getRoomSnapshot(meeting.uuid);
  const elements = Array.isArray(snapshot?.elements) ? snapshot.elements : [];

  if (!elements.length) {
    return null;
  }

  const endedAtIso = endedAt.toISOString();
  const sessionRequestUuid =
    parseSessionRequestUuid(meeting?.sourceRef) ||
    String(meeting?.sourceRef || "unlinked").trim() ||
    "unlinked";
  const ownerUserUuid = resolveMeetingHostUuid(meeting);
  const uploadedBy = options.endedBy?.userUuid ?? ownerUserUuid ?? null;

  let previewAsset = null;
  if (options.previewPngBase64) {
    try {
      const pngBuffer = Buffer.from(String(options.previewPngBase64), "base64");
      if (pngBuffer.length > 0) {
        previewAsset = await uploadMeetingMediaBuffer(pngBuffer, {
          meeting,
          uploadedBy,
          ownerUserUuid,
          scope: sessionRequestUuid,
          entityType: "live-meeting",
          mimeType: "image/png",
          fileName: "whiteboard.png",
          purpose: "teacher_drive",
          endedAt: endedAtIso
        });
      }
    } catch (err) {
      console.warn("[whiteboard] preview png upload failed:", err?.message || err);
    }
  } else if (options.previewMediaUuid) {
    try {
      previewAsset = await getMeetingMediaAsset(String(options.previewMediaUuid));
    } catch (err) {
      console.warn("[whiteboard] preview asset lookup failed:", err?.message || err);
    }
  }

  const scenePayload = {
    meetingUuid: meeting.uuid,
    sourceSystem: meeting.sourceSystem ?? null,
    sourceRef: meeting.sourceRef ?? null,
    sessionRequestUuid,
    title: meeting.title ?? null,
    ownerUserUuid,
    shareScope: "session_participants",
    elements,
    elementCount: elements.length,
    savedAt: snapshot.savedAt ?? endedAtIso,
    archivedAt: endedAtIso
  };

  const sceneBody = JSON.stringify(scenePayload, null, 2);
  const sceneAsset = await uploadMeetingMediaBuffer(sceneBody, {
    meeting,
    uploadedBy,
    ownerUserUuid,
    scope: sessionRequestUuid,
    entityType: "live-meeting",
    mimeType: "text/plain",
    fileName: "scene.json",
    purpose: "teacher_drive",
    endedAt: endedAtIso
  });

  const manifest = {
    meetingUuid: meeting.uuid,
    sourceSystem: meeting.sourceSystem ?? null,
    sourceRef: meeting.sourceRef ?? null,
    sessionRequestUuid,
    title: meeting.title ?? null,
    ownerUserUuid,
    shareScope: "session_participants",
    liveStartedAt: meeting.liveStartedAt?.toISOString?.() ?? null,
    hardEndAt: meeting.hardEndAt?.toISOString?.() ?? null,
    endedAt: endedAtIso,
    endedBy: options.endedBy ?? null,
    elementCount: elements.length,
    storage: "media-api",
    drivePurpose: "teacher_drive",
    sceneMediaUuid: sceneAsset.uuid,
    scenePath: sceneAsset.blobPath ?? null,
    scenePublicUrl: sceneAsset.publicUrl ?? null,
    sceneByteSize: Buffer.byteLength(sceneBody, "utf8"),
    previewMediaUuid: previewAsset?.uuid ?? null,
    previewPath: previewAsset?.blobPath ?? null,
    previewPublicUrl: previewAsset?.publicUrl ?? null,
    previewByteSize: previewAsset?.byteSize ?? null
  };

  const manifestBody = JSON.stringify(manifest, null, 2);
  const manifestAsset = await uploadMeetingMediaBuffer(manifestBody, {
    meeting,
    uploadedBy,
    ownerUserUuid,
    scope: sessionRequestUuid,
    entityType: "live-meeting",
    mimeType: "text/plain",
    fileName: "manifest.json",
    purpose: "teacher_drive",
    endedAt: endedAtIso
  });

  return {
    storage: "media-api",
    ownerUserUuid,
    sessionRequestUuid,
    shareScope: "session_participants",
    sceneMediaUuid: sceneAsset.uuid,
    manifestMediaUuid: manifestAsset.uuid,
    scenePath: sceneAsset.blobPath ?? null,
    manifestPath: manifestAsset.blobPath ?? null,
    scenePublicUrl: sceneAsset.publicUrl ?? null,
    manifestPublicUrl: manifestAsset.publicUrl ?? null,
    previewMediaUuid: previewAsset?.uuid ?? null,
    previewPath: previewAsset?.blobPath ?? null,
    previewPublicUrl: previewAsset?.publicUrl ?? null,
    sceneByteSize: Buffer.byteLength(sceneBody, "utf8"),
    previewByteSize: previewAsset?.byteSize ?? null,
    elementCount: elements.length,
    archivedAt: endedAtIso
  };
}

module.exports = {
  archiveWhiteboardForMeeting
};
