const env = require("../../config/env");

const getHealth = (req, res) =>
  res.success({
    message: "API is healthy",
    data: {
      service: "skyprep-livesession-api",
      env: env.nodeEnv
    }
  });

module.exports = { getHealth };
