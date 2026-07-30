const fs = require("fs");
const path = require("path");
const { WebSocket } = require("ws");

/** @type {Map<string, WhiteboardRoom>} */
const rooms = new Map();

function sanitizeRoomId(roomId) {
  return String(roomId || "")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 120);
}

function snapshotPath(roomId) {
  const dir = path.resolve(__dirname, "../../../.whiteboard-rooms");
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, `${sanitizeRoomId(roomId)}.json`);
}

function loadSnapshot(roomId) {
  try {
    const file = snapshotPath(roomId);
    if (!fs.existsSync(file)) return [];
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    return Array.isArray(parsed?.elements) ? parsed.elements : Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.warn("[whiteboard] failed to load snapshot", roomId, err?.message || err);
    return [];
  }
}

function saveSnapshot(roomId, elements) {
  try {
    const file = snapshotPath(roomId);
    fs.writeFileSync(file, JSON.stringify({ elements, savedAt: new Date().toISOString() }));
  } catch (err) {
    console.warn("[whiteboard] failed to save snapshot", roomId, err?.message || err);
  }
}

class WhiteboardRoom {
  /**
   * @param {string} roomId
   */
  constructor(roomId) {
    this.roomId = roomId;
    /** @type {Map<string, { ws: import('ws').WebSocket, userName: string }>} */
    this.clients = new Map();
    this.elements = loadSnapshot(roomId);
    /** @type {ReturnType<typeof setTimeout> | null} */
    this.saveTimer = null;
  }

  scheduleSave() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      saveSnapshot(this.roomId, this.elements);
    }, 750);
  }

  /**
   * @param {string} sessionId
   * @param {import('ws').WebSocket} ws
   * @param {string} userName
   */
  addClient(sessionId, ws, userName) {
    this.clients.set(sessionId, { ws, userName: userName || "You" });
    this.send(ws, {
      type: "init",
      elements: this.elements,
      sessionId
    });
    this.broadcastPresence();
  }

  /**
   * @param {string} sessionId
   */
  removeClient(sessionId) {
    this.clients.delete(sessionId);
    this.broadcastPresence();
    if (this.clients.size === 0) {
      if (this.saveTimer) clearTimeout(this.saveTimer);
      saveSnapshot(this.roomId, this.elements);
      rooms.delete(this.roomId);
    }
  }

  /**
   * @param {import('ws').WebSocket} ws
   * @param {object} message
   */
  send(ws, message) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
    }
  }

  /**
   * @param {string} exceptSessionId
   * @param {object} message
   */
  broadcast(exceptSessionId, message) {
    const raw = JSON.stringify(message);
    for (const [id, client] of this.clients) {
      if (id === exceptSessionId) continue;
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(raw);
      }
    }
  }

  broadcastPresence() {
    const collaborators = [...this.clients.entries()].map(([sessionId, client]) => ({
      sessionId,
      userName: client.userName
    }));
    for (const [, client] of this.clients) {
      this.send(client.ws, { type: "presence", collaborators });
    }
  }

  /**
   * @param {string} sessionId
   * @param {object} message
   */
  handleMessage(sessionId, message) {
    if (!message || typeof message !== "object") return;
    const client = this.clients.get(sessionId);
    if (!client) return;

    if (message.type === "hello") {
      client.userName = String(message.userName || client.userName || "You").slice(0, 80);
      this.broadcastPresence();
      return;
    }

    if (message.type === "scene" && Array.isArray(message.elements)) {
      this.elements = message.elements;
      this.scheduleSave();
      this.broadcast(sessionId, {
        type: "scene",
        elements: message.elements,
        from: sessionId
      });
      return;
    }

    if (message.type === "pointer" && message.pointer) {
      this.broadcast(sessionId, {
        type: "pointer",
        pointer: message.pointer,
        from: sessionId,
        userName: client.userName
      });
    }
  }
}

/**
 * @param {string} roomId
 */
function makeOrLoadRoom(roomId) {
  const id = sanitizeRoomId(roomId);
  const existing = rooms.get(id);
  if (existing) return existing;
  const room = new WhiteboardRoom(id);
  rooms.set(id, room);
  return room;
}

/**
 * Flush any in-memory whiteboard state to the local snapshot file.
 * @param {string} roomId
 */
function flushRoomSnapshot(roomId) {
  const id = sanitizeRoomId(roomId);
  const room = rooms.get(id);
  if (!room) return;
  if (room.saveTimer) {
    clearTimeout(room.saveTimer);
    room.saveTimer = null;
  }
  saveSnapshot(id, room.elements);
}

/**
 * @param {string} roomId
 * @returns {{ elements: unknown[], savedAt: string | null }}
 */
function getRoomSnapshot(roomId) {
  const id = sanitizeRoomId(roomId);
  const room = rooms.get(id);
  if (room) {
    return {
      elements: Array.isArray(room.elements) ? room.elements : [],
      savedAt: new Date().toISOString()
    };
  }

  try {
    const file = snapshotPath(id);
    if (!fs.existsSync(file)) {
      return { elements: [], savedAt: null };
    }
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    return {
      elements: Array.isArray(parsed?.elements)
        ? parsed.elements
        : Array.isArray(parsed)
          ? parsed
          : [],
      savedAt: typeof parsed?.savedAt === "string" ? parsed.savedAt : null
    };
  } catch (err) {
    console.warn("[whiteboard] failed to read snapshot", id, err?.message || err);
    return { elements: [], savedAt: null };
  }
}

module.exports = {
  makeOrLoadRoom,
  sanitizeRoomId,
  flushRoomSnapshot,
  getRoomSnapshot
};
