const { AccessToken, RoomServiceClient } = require("livekit-server-sdk");
const env = require("../config/env");
const AppError = require("../common/errors/app-error");
const { PROVIDERS } = require("./types");

const TOKEN_TTL_SECONDS = 60 * 60 * 6;

function ensureConfigured() {
  if (!env.livekit.url || !env.livekit.apiKey || !env.livekit.apiSecret) {
    throw new AppError(
      "LiveKit is not configured (set LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET)",
      503,
      { code: "LIVEKIT_NOT_CONFIGURED" }
    );
  }
}

function roomClient() {
  return new RoomServiceClient(env.livekit.url, env.livekit.apiKey, env.livekit.apiSecret);
}

/**
 * @param {import('./types').CreateRoomInput} input
 */
async function createRoom(input) {
  ensureConfigured();
  const client = roomClient();
  try {
    await client.createRoom({
      name: input.roomId,
      emptyTimeout: 60 * 30,
      maxParticipants: 50
    });
  } catch (err) {
    // Room may already exist on retry — treat as success
    const message = String(err?.message || err);
    if (!/already exists|conflict/i.test(message)) {
      throw new AppError(`Failed to create LiveKit room: ${message}`, 502, {
        code: "LIVEKIT_CREATE_ROOM_FAILED"
      });
    }
  }

  return {
    externalRoomId: input.roomId,
    providerMeta: {
      url: env.livekit.url
    }
  };
}

/**
 * @param {import('./types').IssueJoinTokenInput} input
 * @returns {Promise<import('./types').JoinCredentials>}
 */
async function issueJoinToken(input) {
  ensureConfigured();

  const at = new AccessToken(env.livekit.apiKey, env.livekit.apiSecret, {
    identity: input.userUuid,
    name: input.displayName || input.userUuid,
    ttl: TOKEN_TTL_SECONDS
  });

  at.addGrant({
    roomJoin: true,
    room: input.roomId,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
    roomAdmin: input.role === "HOST"
  });

  const token = await at.toJwt();
  const expiresAt = new Date(Date.now() + TOKEN_TTL_SECONDS * 1000).toISOString();

  return {
    provider: PROVIDERS.LIVEKIT,
    token,
    connection: {
      url: env.livekit.url,
      roomName: input.roomId,
      identity: input.userUuid,
      displayName: input.displayName || null
    },
    expiresAt
  };
}

/**
 * @param {{ roomId: string }} input
 */
async function endRoom(input) {
  ensureConfigured();
  const client = roomClient();
  try {
    await client.deleteRoom(input.roomId);
  } catch (err) {
    console.warn("[livekit] endRoom failed:", err?.message || err);
  }
  return { ok: true };
}

module.exports = {
  name: PROVIDERS.LIVEKIT,
  createRoom,
  issueJoinToken,
  endRoom
};
