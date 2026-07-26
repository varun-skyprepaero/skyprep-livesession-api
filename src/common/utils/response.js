function buildSuccessResponse({ message, data = null, statusCode = 200, meta = {} }) {
  return {
    success: true,
    statusCode,
    message,
    data,
    error: null,
    meta
  };
}

function buildErrorResponse({ message, statusCode = 500, details = null, meta = {} }) {
  return {
    success: false,
    statusCode,
    message,
    data: null,
    error: details,
    meta
  };
}

module.exports = {
  buildSuccessResponse,
  buildErrorResponse
};
