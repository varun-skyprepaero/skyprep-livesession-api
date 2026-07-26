const express = require("express");
const { requireClientApiKey } = require("../../common/middleware/client-api-key");
const { requireJoinTicket } = require("../../common/middleware/join-ticket");
const {
  createMeeting,
  getMeeting,
  joinMeeting,
  endMeeting,
  endMeetingAsHost
} = require("./meetings.controller");

const router = express.Router();

router.post("/", requireClientApiKey, createMeeting);
router.get("/:uuid", requireClientApiKey, getMeeting);
router.post("/:uuid/join", requireJoinTicket, joinMeeting);
router.post("/:uuid/end", requireClientApiKey, endMeeting);
router.post("/:uuid/host-end", requireJoinTicket, endMeetingAsHost);

module.exports = router;
