/**
 * @param {{ participants?: Array<{ role?: string | null, userUuid?: string | null }> } | null | undefined} meeting
 * @returns {string | null}
 */
function resolveMeetingHostUuid(meeting) {
  const participants = Array.isArray(meeting?.participants) ? meeting.participants : [];
  const host = participants.find((row) => String(row?.role || "").toUpperCase() === "HOST");
  return host?.userUuid ? String(host.userUuid).trim() : null;
}

module.exports = {
  resolveMeetingHostUuid
};
