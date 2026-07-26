const fs = require("fs");
const path = require("path");
const { sanitizeRoomId } = require("./rooms");

const UPLOAD_DIR = path.resolve(__dirname, "../../../.whiteboard-uploads");

function ensureUploadDir() {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

function assetPath(id) {
  const safe = sanitizeRoomId(id);
  return path.join(UPLOAD_DIR, safe);
}

function metaPath(id) {
  return `${assetPath(id)}.meta.json`;
}

/**
 * @param {string} id
 * @param {Buffer} buffer
 * @param {string} [contentType]
 */
async function storeAsset(id, buffer, contentType) {
  ensureUploadDir();
  fs.writeFileSync(assetPath(id), buffer);
  if (contentType) {
    fs.writeFileSync(metaPath(id), JSON.stringify({ contentType: String(contentType).slice(0, 120) }));
  }
}

/**
 * @param {string} id
 * @returns {{ data: Buffer, contentType: string } | null}
 */
function loadAsset(id) {
  const file = assetPath(id);
  if (!fs.existsSync(file)) return null;
  let contentType = "application/octet-stream";
  try {
    if (fs.existsSync(metaPath(id))) {
      const meta = JSON.parse(fs.readFileSync(metaPath(id), "utf8"));
      if (meta?.contentType) contentType = meta.contentType;
    }
  } catch {
    /* ignore */
  }
  return { data: fs.readFileSync(file), contentType };
}

module.exports = {
  storeAsset,
  loadAsset,
  UPLOAD_DIR
};
