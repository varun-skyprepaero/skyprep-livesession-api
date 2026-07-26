const jwt = require("jsonwebtoken");
const AppError = require("../errors/app-error");
const env = require("../../config/env");

/**
 * Verify a join ticket minted by classroom-backend.
 * Payload: { meetingUuid, userUuid, role?, displayName?, exp }
 */
function requireJoinTicket(req, res, next) {
  if (!env.joinTicketSecret) {
    if (env.nodeEnv === "production") {
      return next(new AppError("Join ticket secret is not configured", 503));
    }
  }

  const header = req.get("Authorization") || "";
  const bearer = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const ticket =
    bearer ||
    (typeof req.body?.ticket === "string" ? req.body.ticket.trim() : "") ||
    (typeof req.query?.ticket === "string" ? req.query.ticket.trim() : "");

  if (!ticket) {
    return next(new AppError("Join ticket is required", 401, { code: "JOIN_TICKET_REQUIRED" }));
  }

  const secret = env.joinTicketSecret || "skyprep-join-ticket-local-dev";

  try {
    const payload = jwt.verify(ticket, secret);
    if (!payload?.meetingUuid || !payload?.userUuid) {
      return next(new AppError("Invalid join ticket", 401, { code: "JOIN_TICKET_INVALID" }));
    }
    req.joinTicket = {
      meetingUuid: String(payload.meetingUuid),
      userUuid: String(payload.userUuid),
      role: payload.role ? String(payload.role) : null,
      displayName: payload.displayName ? String(payload.displayName) : null
    };
    return next();
  } catch {
    return next(new AppError("Invalid or expired join ticket", 401, { code: "JOIN_TICKET_INVALID" }));
  }
}

module.exports = {
  requireJoinTicket
};
