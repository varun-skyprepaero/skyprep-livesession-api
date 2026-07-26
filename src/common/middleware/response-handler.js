const {
  buildSuccessResponse,
  buildErrorResponse
} = require("../utils/response");

const getMeta = (req) => ({
  timestamp: new Date().toISOString(),
  path: req.originalUrl
});

module.exports = (req, res, next) => {
  res.success = ({ message, data = null, statusCode = 200, meta = {} } = {}) =>
    res.status(statusCode).json(
      buildSuccessResponse({
        message,
        data,
        statusCode,
        meta: { ...getMeta(req), ...meta }
      })
    );

  res.error = ({ message, statusCode = 500, details = null, meta = {} } = {}) =>
    res.status(statusCode).json(
      buildErrorResponse({
        message,
        statusCode,
        details,
        meta: { ...getMeta(req), ...meta }
      })
    );

  next();
};
