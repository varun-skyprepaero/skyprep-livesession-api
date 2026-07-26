const AppError = require("../errors/app-error");
const env = require("../../config/env");

const HEADER = "x-livesession-api-key";

function requireClientApiKey(req, res, next) {
  const expected = env.livesessionApiKey;

  if (!expected) {
    if (env.nodeEnv === "production") {
      return next(new AppError("Livesession API key is not configured", 503));
    }
    console.warn(
      "[livesession-api] LIVESESSION_API_KEY is not set; routes are open (development only)."
    );
    return next();
  }

  const received = req.get(HEADER);
  if (!received || received !== expected) {
    return next(new AppError("Unauthorized", 401));
  }

  return next();
}

module.exports = {
  requireClientApiKey,
  CLIENT_API_KEY_HEADER: HEADER
};
