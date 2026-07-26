const { RtcTokenBuilder, RtcRole } = require("agora-token");
const env = require("../config/env");
const AppError = require("../common/errors/app-error");
const { PROVIDERS } = require("./types");

const TOKEN_TTL_SECONDS = 60 * 60 * 6;

function ensureTokenConfigured() {
  if (!env.agora.appId || !env.agora.appCertificate) {
    throw new AppError("Agora is not configured (set AGORA_APP_ID and AGORA_APP_CERTIFICATE)", 503, {
      code: "AGORA_NOT_CONFIGURED"
    });
  }
}

/**
 * @param {import('./types').CreateRoomInput} input
 */
async function createRoom(input) {
  // Channel names are client-side for Agora; no REST create required.
  // App ID is optional at create time so meetings can be scheduled before keys are set.
  return {
    externalRoomId: input.roomId,
    providerMeta: env.agora.appId ? { appId: env.agora.appId } : {}
  };
}

/**
 * @param {import('./types').IssueJoinTokenInput} input
 * @returns {Promise<import('./types').JoinCredentials>}
 */
async function issueJoinToken(input) {
  ensureTokenConfigured();

  const role = input.role === "HOST" ? RtcRole.PUBLISHER : RtcRole.PUBLISHER;
  const expireAt = Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS;
  // Agora uid must be uint32; derive a stable numeric uid from uuid hash.
  const uid = hashUuidToUid(input.userUuid);
  // Second client for screen share (one video track per AgoraRTCClient).
  const screenUid = ensureDistinctScreenUid(uid, hashUuidToUid(`${input.userUuid}:screen`));

  const token = RtcTokenBuilder.buildTokenWithUid(
    env.agora.appId,
    env.agora.appCertificate,
    input.roomId,
    uid,
    role,
    expireAt,
    expireAt
  );
  const screenToken = RtcTokenBuilder.buildTokenWithUid(
    env.agora.appId,
    env.agora.appCertificate,
    input.roomId,
    screenUid,
    role,
    expireAt,
    expireAt
  );

  return {
    provider: PROVIDERS.AGORA,
    token,
    connection: {
      appId: env.agora.appId,
      channel: input.roomId,
      uid,
      screenUid,
      screenToken,
      displayName: input.displayName || null
    },
    expiresAt: new Date(expireAt * 1000).toISOString()
  };
}

/**
 * @param {{ roomId: string }} _input
 */
async function endRoom(_input) {
  // Agora channels dissolve when empty; nothing to tear down server-side.
  return { ok: true };
}

function hashUuidToUid(userUuid) {
  let hash = 0;
  const str = String(userUuid || "guest");
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  // Avoid 0 (Agora treats 0 as "let server assign")
  return hash === 0 ? 1 : hash;
}

function ensureDistinctScreenUid(cameraUid, screenUid) {
  if (screenUid !== cameraUid) return screenUid;
  return cameraUid === 1 ? 2 : (cameraUid ^ 0x5a5a5a5a) >>> 0 || 1;
}

module.exports = {
  name: PROVIDERS.AGORA,
  createRoom,
  issueJoinToken,
  endRoom
};
