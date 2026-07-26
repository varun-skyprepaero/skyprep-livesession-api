const meetingsService = require("./meetings.service");

async function createMeeting(req, res, next) {
  try {
    const meeting = await meetingsService.createMeeting(req.body || {});
    return res.success({
      message: "Meeting created",
      data: meeting,
      statusCode: 201
    });
  } catch (err) {
    return next(err);
  }
}

async function getMeeting(req, res, next) {
  try {
    const meeting = await meetingsService.getMeetingByUuid(req.params.uuid);
    return res.success({
      message: "Meeting fetched",
      data: meeting
    });
  } catch (err) {
    return next(err);
  }
}

async function joinMeeting(req, res, next) {
  try {
    const result = await meetingsService.joinMeeting(req.params.uuid, req.joinTicket);
    return res.success({
      message: "Join credentials issued",
      data: result
    });
  } catch (err) {
    return next(err);
  }
}

async function endMeeting(req, res, next) {
  try {
    const meeting = await meetingsService.endMeeting(req.params.uuid);
    return res.success({
      message: "Meeting ended",
      data: meeting
    });
  } catch (err) {
    return next(err);
  }
}

async function endMeetingAsHost(req, res, next) {
  try {
    const meeting = await meetingsService.endMeetingAsHost(req.params.uuid, req.joinTicket);
    return res.success({
      message: "Meeting ended",
      data: meeting
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createMeeting,
  getMeeting,
  joinMeeting,
  endMeeting,
  endMeetingAsHost
};
