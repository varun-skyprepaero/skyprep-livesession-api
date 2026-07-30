const express = require("express");
const { requireClientApiKey } = require("../../common/middleware/client-api-key");
const { requireJoinTicket } = require("../../common/middleware/join-ticket");
const {
  createMeeting,
  getMeeting,
  joinMeeting,
  endMeeting,
  endMeetingAsHost,
  extendSession,
  getMeetingBySource,
  listMeetingEvents,
  recordMeetingEvent
} = require("./meetings.controller");

const router = express.Router();

router.post("/", requireClientApiKey, createMeeting);
router.get("/by-source", requireClientApiKey, getMeetingBySource);
router.get("/:uuid", requireClientApiKey, getMeeting);
router.get("/:uuid/events", requireClientApiKey, listMeetingEvents);
router.post("/:uuid/join", requireJoinTicket, joinMeeting);
router.post("/:uuid/events", requireJoinTicket, recordMeetingEvent);
router.post("/:uuid/end", requireClientApiKey, endMeeting);
router.post("/:uuid/host-end", requireJoinTicket, endMeetingAsHost);
router.post("/:uuid/extend-session", requireJoinTicket, extendSession);

module.exports = router;
