const PROVIDERS = Object.freeze({
  AGORA: "agora",
  LIVEKIT: "livekit"
});

const PROVIDER_TO_PRISMA = Object.freeze({
  agora: "AGORA",
  livekit: "LIVEKIT"
});

const PRISMA_TO_PROVIDER = Object.freeze({
  AGORA: "agora",
  LIVEKIT: "livekit"
});

/**
 * @typedef {{ roomId: string, title?: string | null, scheduledAt?: Date | null }} CreateRoomInput
 * @typedef {{
 *   roomId: string,
 *   userUuid: string,
 *   displayName?: string | null,
 *   role: 'HOST' | 'PARTICIPANT'
 * }} IssueJoinTokenInput
 * @typedef {{
 *   provider: string,
 *   token: string,
 *   connection: Record<string, unknown>,
 *   expiresAt?: string | null
 * }} JoinCredentials
 */

module.exports = {
  PROVIDERS,
  PROVIDER_TO_PRISMA,
  PRISMA_TO_PROVIDER
};
