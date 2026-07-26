const express = require("express");
const healthRoutes = require("./health/health.routes");
const meetingsRoutes = require("./meetings/meetings.routes");

const modulesRouter = express.Router();

modulesRouter.use("/health", healthRoutes);
modulesRouter.use("/meetings", meetingsRoutes);
modulesRouter.use("/whiteboard", require("./whiteboard/whiteboard.routes"));

module.exports = modulesRouter;
