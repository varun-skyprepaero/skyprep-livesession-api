const cors = require("cors");

function parseExtraOrigins() {
  return (process.env.CORS_ALLOWED_ORIGINS || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

function isLocalDevHost(hostname) {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname.endsWith(".localhost")
  );
}

function isSkyprepHost(hostname) {
  const host = hostname.toLowerCase();
  return host === "skyprepaero.com" || host.endsWith(".skyprepaero.com");
}

function isVercelPreviewHost(hostname) {
  return hostname.endsWith(".vercel.app");
}

function allowVercelPreviews() {
  return process.env.CORS_ALLOW_VERCEL_PREVIEWS !== "false";
}

function isAllowedOrigin(origin) {
  if (!origin) return true;
  if (parseExtraOrigins().includes(origin)) return true;

  let hostname;
  try {
    hostname = new URL(origin).hostname;
  } catch {
    return false;
  }

  if (isSkyprepHost(hostname)) return true;

  if (allowVercelPreviews() && isVercelPreviewHost(hostname)) return true;

  const nodeEnv = (process.env.NODE_ENV || "development").trim().toLowerCase();
  if (nodeEnv !== "production" && isLocalDevHost(hostname)) return true;

  return false;
}

const ALLOWED_METHODS = ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"];
const ALLOWED_HEADERS = [
  "Content-Type",
  "Authorization",
  "Accept",
  "x-livesession-api-key",
  "X-Livesession-Api-Key"
];

function createCorsMiddleware() {
  return cors({
    origin(origin, callback) {
      if (isAllowedOrigin(origin)) {
        callback(null, origin || true);
      } else if (origin) {
        callback(null, false);
      } else {
        callback(null, true);
      }
    },
    credentials: true,
    methods: ALLOWED_METHODS,
    allowedHeaders: ALLOWED_HEADERS,
    optionsSuccessStatus: 204
  });
}

module.exports = { createCorsMiddleware };
