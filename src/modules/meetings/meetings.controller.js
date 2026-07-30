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
    const previewUuid = String(req.body?.whiteboardPreviewMediaUuid || "").trim() || null;
    const previewPngBase64 =
      typeof req.body?.whiteboardPreviewPngBase64 === "string"
        ? req.body.whiteboardPreviewPngBase64.trim()
        : null;
    const meeting = await meetingsService.endMeetingAsHost(req.params.uuid, req.joinTicket, {
      whiteboardPreviewMediaUuid: previewUuid,
      whiteboardPreviewPngBase64: previewPngBase64 || null
    });
    return res.success({
      message: "Meeting ended",
      data: meeting
    });
  } catch (err) {
    return next(err);
  }
}

async function extendSession(req, res, next) {
  try {
    const minutes = req.body?.minutes;
    const result = await meetingsService.extendSession(req.params.uuid, req.joinTicket, {
      minutes: minutes != null ? Number(minutes) : null
    });
    return res.success({
      message: "Session extended",
      data: result
    });
  } catch (err) {
    return next(err);
  }
}

async function getMeetingBySource(req, res, next) {
  try {
    const meeting = await meetingsService.getMeetingBySource(
      req.query.sourceSystem,
      req.query.sourceRef
    );
    return res.success({
      message: "Meeting fetched",
      data: meeting
    });
  } catch (err) {
    return next(err);
  }
}

async function listMeetingEvents(req, res, next) {
  try {
    const events = await meetingsService.listMeetingEvents(req.params.uuid);
    return res.success({
      message: "Meeting events fetched",
      data: { events }
    });
  } catch (err) {
    return next(err);
  }
}

async function recordMeetingEvent(req, res, next) {
  try {
    const event = await meetingsService.recordClientMeetingEvent(
      req.params.uuid,
      req.joinTicket,
      req.body || {}
    );
    return res.success({
      message: "Event recorded",
      data: event,
      statusCode: 201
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
  endMeetingAsHost,
  extendSession,
  getMeetingBySource,
  listMeetingEvents,
  recordMeetingEvent
};
