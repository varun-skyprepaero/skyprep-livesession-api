const { WebSocketServer } = require("ws");
const jwt = require("jsonwebtoken");
const { randomUUID } = require("crypto");
const env = require("../../config/env");
const { makeOrLoadRoom } = require("./rooms");

/**
 * Attach whiteboard WebSocket upgrade handler to the HTTP server.
 * Path: /api/v1/whiteboard/connect/:meetingUuid?ticket=...&sessionId=...
 *
 * @param {import('http').Server} server
 */ 
function attachWhiteboardWebSocket(server) {
  const wss = new WebSocketServer({ noServer: true });
  const version = env.api.version || "v1";
  const prefix = `/api/${version}/whiteboard/connect/`;

  server.on("upgrade", (req, socket, head) => {
    try {
      const host = req.headers.host || "localhost";
      const url = new URL(req.url || "/", `http://${host}`);
      if (!url.pathname.startsWith(prefix)) {
        return;
      }

      const meetingUuid = decodeURIComponent(url.pathname.slice(prefix.length).split("/")[0] || "");
      const ticket = url.searchParams.get("ticket") || "";
      const sessionId = url.searchParams.get("sessionId") || randomUUID();

      if (!meetingUuid || !ticket) {
        socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
        socket.destroy();
        return;
      }

      const secret = env.joinTicketSecret || "skyprep-join-ticket-local-dev";
      let payload;
      try {
        payload = jwt.verify(ticket, secret);
      } catch {
        socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
        socket.destroy();
        return;
      }

      if (!payload?.meetingUuid || String(payload.meetingUuid) !== meetingUuid) {
        socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
        socket.destroy();
        return;
      }

      const userName =
        (payload.displayName && String(payload.displayName)) ||
        (payload.userUuid && String(payload.userUuid).slice(0, 8)) ||
        "You";

      wss.handleUpgrade(req, socket, head, (ws) => {
        const room = makeOrLoadRoom(meetingUuid);
        room.addClient(sessionId, ws, userName);

        ws.on("message", (data) => {
          try {
            const text = typeof data === "string" ? data : data.toString("utf8");
            const message = JSON.parse(text);
            room.handleMessage(sessionId, message);
          } catch (err) {
            console.warn("[whiteboard] bad message:", err?.message || err);
          }
        });

        ws.on("close", () => {
          room.removeClient(sessionId);
        });

        ws.on("error", () => {
          room.removeClient(sessionId);
        });
      });
    } catch (err) {
      console.warn("[whiteboard] upgrade failed:", err?.message || err);
      try {
        socket.destroy();
      } catch {
        /* ignore */
      }
    }
  });
}

module.exports = {
  attachWhiteboardWebSocket
};
