const { parseSessionRequestUuid } = require("./whiteboard-archive-path");

/**
 * @param {{
 *   uuid?: string | null,
 *   sourceSystem?: string | null,
 *   sourceRef?: string | null,
 * }} meeting
 */
function buildMeetingMediaContext(meeting) {
  const meetingUuid = String(meeting?.uuid || "").trim();
  if (!meetingUuid) {
    throw new Error("Meeting uuid is required for media uploads");
  }

  const sessionUuid =
    parseSessionRequestUuid(meeting?.sourceRef) ||
    String(meeting?.sourceRef || "unlinked").trim() ||
    "unlinked";

  return {
    scope: String(meeting?.sourceSystem || "live-sessions").trim() || "live-sessions",
    entityType: "live-meeting",
    entityUuid: meetingUuid,
    ownerEntityUuid: sessionUuid
  };
}

module.exports = {
  buildMeetingMediaContext
};
