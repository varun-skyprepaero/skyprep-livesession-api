/** Base live session length before optional extension. */
const SESSION_BASE_MINUTES = 90;

/** One-time extension window if the host has not ended the call. */
const SESSION_EXTENSION_MINUTES = 30;

const SESSION_BASE_MS = SESSION_BASE_MINUTES * 60 * 1000;
const SESSION_EXTENSION_MS = SESSION_EXTENSION_MINUTES * 60 * 1000;
const SESSION_MAX_MS = SESSION_BASE_MS + SESSION_EXTENSION_MS;

/** Host may request extension within this many ms before the current limit. */
const SESSION_EXTEND_LEAD_MS = 15 * 60 * 1000;

/** Grace period after a limit before auto-ending if the host does not extend. */
const SESSION_EXTEND_GRACE_MS = 120_000;

/** Additional extension options after the initial 30-minute extension. */
const SESSION_EXTRA_EXTENSION_OPTIONS = [30, 40, 45, 60];

/**
 * @param {{ liveStartedAt?: Date | null, hardEndAt?: Date | null, sessionExtended?: boolean | null }} meeting
 * @param {number} [nowMs]
 */
function buildSessionLimits(meeting, nowMs = Date.now()) {
  const base = {
    liveStartedAt: null,
    baseEndAt: null,
    hardEndAt: null,
    sessionExtended: Boolean(meeting?.sessionExtended),
    baseMinutes: SESSION_BASE_MINUTES,
    extensionMinutes: SESSION_EXTENSION_MINUTES,
    maxMinutes: SESSION_BASE_MINUTES + SESSION_EXTENSION_MINUTES,
    remainingMs: null,
    elapsedMs: null,
    expired: false,
    atBaseLimit: false,
    atHardLimit: false,
    canExtend: false,
    extendPhase: null,
    extensionOptions: /** @type {number[]} */ ([]),
  };

  const startedAt = meeting?.liveStartedAt;
  if (!(startedAt instanceof Date) || Number.isNaN(startedAt.getTime())) {
    return base;
  }

  const startedMs = startedAt.getTime();
  const extended = Boolean(meeting.sessionExtended);
  const baseEndMs = startedMs + SESSION_BASE_MS;
  const hardEndMs =
    meeting?.hardEndAt instanceof Date && !Number.isNaN(meeting.hardEndAt.getTime())
      ? meeting.hardEndAt.getTime()
      : startedMs + (extended ? SESSION_MAX_MS : SESSION_BASE_MS);
  const elapsedMs = Math.max(0, nowMs - startedMs);
  const remainingMs = Math.max(0, hardEndMs - nowMs);
  const atBaseLimit = !extended && nowMs >= baseEndMs;
  const atHardLimit = extended && nowMs >= hardEndMs;

  const withinBaseExtendWindow =
    !extended &&
    nowMs >= baseEndMs - SESSION_EXTEND_LEAD_MS &&
    nowMs <= baseEndMs + SESSION_EXTEND_GRACE_MS;
  const withinHardExtendWindow =
    extended &&
    nowMs >= hardEndMs - SESSION_EXTEND_LEAD_MS &&
    nowMs <= hardEndMs + SESSION_EXTEND_GRACE_MS;

  let extendPhase = null;
  let extensionOptions = /** @type {number[]} */ ([]);

  if (withinBaseExtendWindow) {
    extendPhase = "base";
    extensionOptions = [SESSION_EXTENSION_MINUTES];
  } else if (withinHardExtendWindow) {
    extendPhase = "hard";
    extensionOptions = [...SESSION_EXTRA_EXTENSION_OPTIONS];
  }

  return {
    liveStartedAt: startedAt.toISOString(),
    baseEndAt: new Date(baseEndMs).toISOString(),
    hardEndAt: new Date(hardEndMs).toISOString(),
    sessionExtended: extended,
    baseMinutes: SESSION_BASE_MINUTES,
    extensionMinutes: SESSION_EXTENSION_MINUTES,
    maxMinutes: SESSION_BASE_MINUTES + SESSION_EXTENSION_MINUTES,
    remainingMs,
    elapsedMs,
    expired: nowMs >= hardEndMs,
    atBaseLimit,
    atHardLimit,
    canExtend: Boolean(extendPhase),
    extendPhase,
    extensionOptions,
  };
}

/**
 * @param {{ liveStartedAt?: Date | null, hardEndAt?: Date | null, sessionExtended?: boolean | null, status?: string | null }} meeting
 */
function assertSessionTimeAvailable(meeting) {
  if (meeting?.status === "ENDED" || meeting?.status === "CANCELLED") return;
  const limits = buildSessionLimits(meeting);
  if (limits.expired) {
    const AppError = require("../common/errors/app-error");
    throw new AppError("This live class has reached its time limit", 409, {
      code: "SESSION_TIME_EXPIRED",
      hardEndAt: limits.hardEndAt,
    });
  }
}

module.exports = {
  SESSION_BASE_MINUTES,
  SESSION_EXTENSION_MINUTES,
  SESSION_BASE_MS,
  SESSION_EXTENSION_MS,
  SESSION_MAX_MS,
  SESSION_EXTEND_LEAD_MS,
  SESSION_EXTEND_GRACE_MS,
  SESSION_EXTRA_EXTENSION_OPTIONS,
  buildSessionLimits,
  assertSessionTimeAvailable,
};
