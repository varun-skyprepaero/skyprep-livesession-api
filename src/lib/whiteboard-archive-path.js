/**
 * @param {string | null | undefined} raw
 * @param {string} [fallback]
 */
function sanitizePathSegment(raw, fallback = "_unknown") {
  const value = String(raw || "")
    .trim()
    .replace(/[^\w.-]/g, "_")
    .slice(0, 128);
  return value || fallback;
}

/**
 * @param {string | null | undefined} sourceRef
 */
function parseSessionRequestUuid(sourceRef) {
  const ref = String(sourceRef || "").trim();
  const match = ref.match(/^session-request:(.+)$/i);
  return match ? sanitizePathSegment(match[1]) : null;
}

/**
 * Relative blob path prefix for a meeting whiteboard archive in skyprep-media-api.
 * Example:
 *   skyprep-classroom/live-sessions/{sessionRequestUuid}/meetings/{meetingUuid}/whiteboard/{endedAt}/
 *
 * @param {{
 *   uuid?: string | null,
 *   sourceSystem?: string | null,
 *   sourceRef?: string | null,
 *   endedAt?: Date,
 * }} meeting
 */
function buildWhiteboardArchivePrefix(meeting, endedAt = new Date()) {
  const meetingUuid = sanitizePathSegment(meeting?.uuid, "meeting");
  const sourceSystem = sanitizePathSegment(meeting?.sourceSystem, "unknown-source");
  const sessionUuid =
    parseSessionRequestUuid(meeting?.sourceRef) || sanitizePathSegment(meeting?.sourceRef, "unlinked");
  const endedSegment = endedAt.toISOString().replace(/[:.]/g, "-");

  return `${sourceSystem}/live-sessions/${sessionUuid}/meetings/${meetingUuid}/whiteboard/${endedSegment}`;
}

/**
 * @param {ReturnType<typeof buildWhiteboardArchivePrefix>} prefix
 */
function buildWhiteboardScenePath(prefix) {
  return `${prefix}/scene.json`;
}

/**
 * @param {ReturnType<typeof buildWhiteboardArchivePrefix>} prefix
 */
function buildWhiteboardManifestPath(prefix) {
  return `${prefix}/manifest.json`;
}

module.exports = {
  buildWhiteboardArchivePrefix,
  buildWhiteboardScenePath,
  buildWhiteboardManifestPath,
  parseSessionRequestUuid
};
