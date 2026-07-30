/**
 * Vercel serverless entry — routes all HTTP traffic to the Express app.
 * Local dev still uses `npm run dev` → src/server.js (includes whiteboard WebSocket).
 */
const app = require("../src/app");

module.exports = app;
