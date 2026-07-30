const express = require("express");
const helmet = require("helmet");
const morgan = require("morgan");
const { createCorsMiddleware } = require("./common/middleware/cors");
const env = require("./config/env");
const moduleRoutes = require("./modules");
const responseHandler = require("./common/middleware/response-handler");
const notFound = require("./common/middleware/not-found");
const errorHandler = require("./common/middleware/error-handler");

const app = express();

app.use(createCorsMiddleware());
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }
  })
);
app.use(morgan("dev"));
app.use(express.json({ limit: "15mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(responseHandler);

app.get("/", (req, res) =>
  res.success({
    message: "SkyPrep livesession API is running",
    data: {
      service: "skyprep-livesession-api",
      version: env.api.version
    }
  })
);

app.use(`/api/${env.api.version}`, moduleRoutes);
app.use(notFound);
app.use(errorHandler);

module.exports = app;
