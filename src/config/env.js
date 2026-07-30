const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

function parseFeatureProviders() {
  const raw = process.env.LIVE_SESSION_FEATURE_PROVIDERS || "";
  if (!raw.trim()) {
    return { live_class: "agora", buddy_mode: "livekit" };
  }
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    console.warn("[livesession-api] Invalid LIVE_SESSION_FEATURE_PROVIDERS JSON; using defaults");
  }
  return { live_class: "agora", buddy_mode: "livekit" };
}

module.exports = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT) || 4030,
  databaseUrl: process.env.DATABASE_URL || "",
  livesessionApiKey: process.env.LIVESESSION_API_KEY || "",
  joinTicketSecret: process.env.JOIN_TICKET_SECRET || "",
  api: {
    version: process.env.API_VERSION || "v1"
  },
  featureProviders: parseFeatureProviders(),
  defaultProvider: (process.env.LIVE_SESSION_DEFAULT_PROVIDER || "agora").toLowerCase(),
  livesessionsFrontendUrl: (process.env.LIVESESSIONS_FRONTEND_URL || "http://localhost:5178").replace(
    /\/$/,
    ""
  ),
  publicApiUrl: (process.env.LIVESESSION_PUBLIC_URL || process.env.PUBLIC_API_URL || "").replace(
    /\/$/,
    ""
  ),
  agora: {
    appId: (process.env.AGORA_APP_ID || "").trim(),
    appCertificate: (process.env.AGORA_APP_CERTIFICATE || "").trim()
  },
  livekit: {
    url: (process.env.LIVEKIT_URL || "").trim().replace(/\/$/, ""), 
    apiKey: (process.env.LIVEKIT_API_KEY || "").trim(),
    apiSecret: (process.env.LIVEKIT_API_SECRET || "").trim()
  },
  media: {
    apiBaseUrl: (process.env.MEDIA_API_BASE_URL || "").replace(/\/$/, ""),
    apiKey: process.env.MEDIA_API_KEY || "",
    timeoutMs: Number(process.env.MEDIA_API_TIMEOUT_MS) || 30000
  }
};
