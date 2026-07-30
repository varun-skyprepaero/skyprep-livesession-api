const { requestMedia } = require("../../lib/media-api.client");
const { buildMeetingMediaContext } = require("../../lib/meeting-media-context");
const AppError = require("../../common/errors/app-error");

/**
 * @param {{
 *   meeting: { uuid?: string | null, sourceSystem?: string | null, sourceRef?: string | null },
 *   uploadedBy?: string | null,
 *   ownerUserUuid?: string | null,
 *   entityType?: string | null,
 *   scope?: string | null,
 *   mimeType: string,
 *   fileName: string,
 *   byteSize: number,
 *   purpose?: string,
 *   endedAt?: string | null,
 * }} input
 */
async function presignMeetingMediaUpload(input) {
  const context = buildMeetingMediaContext(input.meeting);
  const purpose = input.purpose || "live_session_media";
  const isTeacherDrive = purpose === "teacher_drive";

  const data = await requestMedia({
    method: "POST",
    path: "/uploads/presign",
    body: {
      mimeType: input.mimeType,
      fileName: input.fileName,
      byteSize: input.byteSize,
      purpose,
      scope: input.scope ?? context.ownerEntityUuid,
      entityType: input.entityType || context.entityType,
      entityUuid: context.entityUuid,
      ownerEntityUuid: isTeacherDrive ? context.entityUuid : context.ownerEntityUuid,
      ownerUserUuid: input.ownerUserUuid ?? input.uploadedBy ?? null,
      uploadedByUuid: input.uploadedBy ?? null,
      endedAt: input.endedAt ?? null
    }
  });

  if (!data?.asset?.uuid || !data?.uploadUrl) {
    throw new AppError("Media API presign response was invalid", 502, { code: "MEDIA_PRESIGN_INVALID" });
  }

  return data;
}

/**
 * @param {string} uuid
 */
async function confirmMeetingMediaUpload(uuid) {
  const data = await requestMedia({
    method: "POST",
    path: `/uploads/${encodeURIComponent(uuid)}/confirm`
  });
  return data?.asset ?? data;
}

/**
 * @param {string} uuid
 */
async function getMeetingMediaAsset(uuid) {
  const data = await requestMedia({
    method: "GET",
    path: `/uploads/${encodeURIComponent(uuid)}`
  });
  return data?.asset ?? data;
}

/**
 * @param {Buffer | Uint8Array | string} body
 * @param {{
 *   meeting: { uuid?: string | null, sourceSystem?: string | null, sourceRef?: string | null },
 *   uploadedBy?: string | null,
 *   ownerUserUuid?: string | null,
 *   entityType?: string | null,
 *   scope?: string | null,
 *   mimeType: string,
 *   fileName: string,
 *   purpose?: string,
 *   endedAt?: string | null,
 * }} input
 */
async function uploadMeetingMediaBuffer(body, input) {
  const buffer = Buffer.isBuffer(body) ? body : Buffer.from(body);
  if (!buffer.length) {
    throw new AppError("Empty upload body", 400);
  }

  const presign = await presignMeetingMediaUpload({
    ...input,
    byteSize: buffer.length
  });

  const uploadRes = await fetch(presign.uploadUrl, {
    method: "PUT",
    headers: presign.requiredHeaders ?? {
      "x-ms-blob-type": "BlockBlob",
      "Content-Type": input.mimeType
    },
    body: buffer
  });

  if (!uploadRes.ok) {
    throw new AppError("Upload to media storage failed", 502, { code: "MEDIA_UPLOAD_FAILED" });
  }

  return confirmMeetingMediaUpload(presign.asset.uuid);
}

module.exports = {
  presignMeetingMediaUpload,
  confirmMeetingMediaUpload,
  getMeetingMediaAsset,
  uploadMeetingMediaBuffer
};
