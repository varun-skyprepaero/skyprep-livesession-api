const env = require("../config/env");
const AppError = require("../common/errors/app-error");

function mediaHeaders() {
  const headers = { Accept: "application/json" };
  if (env.media.apiKey) {
    headers["x-media-api-key"] = env.media.apiKey;
  }
  return headers;
}

function buildMediaUrl(path, query) {
  const params = new URLSearchParams();
  if (query && typeof query === "object") {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null) continue;
      params.set(key, String(value));
    }
  }
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const qs = params.toString();
  return `${env.media.apiBaseUrl}/api/${env.api.version}${normalizedPath}${qs ? `?${qs}` : ""}`;
}

/**
 * @param {{ method?: string, path: string, query?: Record<string, unknown>, body?: unknown }} options
 */
async function requestMedia({ method = "GET", path, query, body: requestBody }) {
  if (!env.media.apiBaseUrl) {
    throw new AppError("Media API is not configured (set MEDIA_API_BASE_URL)", 503, {
      code: "MEDIA_NOT_CONFIGURED"
    });
  }

  const url = buildMediaUrl(path, query);
  const headers = mediaHeaders();
  const init = {
    method: method.toUpperCase(),
    headers,
    signal: AbortSignal.timeout(env.media.timeoutMs)
  };
  const upperMethod = init.method;
  if (
    requestBody !== undefined &&
    requestBody !== null &&
    upperMethod !== "GET" &&
    upperMethod !== "HEAD"
  ) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(requestBody);
  }

  let res;
  try {
    res = await fetch(url, init);
  } catch (err) {
    throw new AppError(
      typeof err?.message === "string" ? err.message : "Media API request failed",
      502,
      { code: "MEDIA_UNREACHABLE" }
    );
  }

  let payload = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  if (!res.ok) {
    const message =
      typeof payload?.message === "string" ? payload.message : "Media API request failed";
    throw new AppError(message, res.status, payload?.error ?? null);
  }

  return payload?.data ?? payload;
}

module.exports = {
  requestMedia
};
