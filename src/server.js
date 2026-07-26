const app = require("./app");
const env = require("./config/env");
const { attachWhiteboardWebSocket } = require("./modules/whiteboard/attach");

const server = app.listen(env.port, () => {
  console.log(`skyprep-livesession-api listening on port ${env.port}`);
});

attachWhiteboardWebSocket(server);

const shutdown = () => {
  server.close(() => process.exit(0));
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
