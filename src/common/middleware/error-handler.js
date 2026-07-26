const AppError = require("../errors/app-error");

module.exports = (err, req, res, _next) => {
  const isKnownError = err instanceof AppError;
  const statusCode = isKnownError ? err.statusCode : 500;

  if (!isKnownError) {
    console.error(err);
  }

  return res.error({
    statusCode,
    message: err.message || "Internal server error",
    details: isKnownError ? err.details : null
  });
};
