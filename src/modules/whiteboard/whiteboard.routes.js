const express = require("express");
const { randomUUID } = require("crypto");
const { requireJoinTicket } = require("../../common/middleware/join-ticket");
const AppError = require("../../common/errors/app-error");
const { storeAsset, loadAsset } = require("./assets");

const router = express.Router();

/**
 * Upload whiteboard asset (images etc). Body = raw bytes.
 * PUT /api/v1/whiteboard/assets/:id?ticket=...
 */
router.put(
  "/assets/:id",
  requireJoinTicket,
  express.raw({ type: "*/*", limit: "12mb" }),
  async (req, res, next) => {
    try {
      const id = String(req.params.id || "").slice(0, 120);
      if (!id) throw new AppError("Asset id required", 400);
      const body = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || []);
      if (!body.length) throw new AppError("Empty asset", 400);
      const contentType = req.get("Content-Type") || "application/octet-stream";
      await storeAsset(id, body, contentType);
      return res.success({
        message: "Uploaded",
        data: { id }
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * Download whiteboard asset.
 * GET /api/v1/whiteboard/assets/:id
 */
router.get("/assets/:id", (req, res, next) => {
  try {
    const id = String(req.params.id || "").slice(0, 120);
    const asset = loadAsset(id);
    if (!asset) throw new AppError("Asset not found", 404);
    res.setHeader("Content-Type", asset.contentType || "application/octet-stream");
    res.setHeader("Content-Security-Policy", "default-src 'none'");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    return res.status(200).end(asset.data);
  } catch (err) {
    return next(err);
  }
});

/**
 * Helper for clients that want a pre-minted asset id.
 */
router.post("/assets", requireJoinTicket, (req, res) => {
  const id = randomUUID().replace(/-/g, "");
  return res.success({
    message: "Asset id created",
    data: { id }
  });
});

module.exports = router;
