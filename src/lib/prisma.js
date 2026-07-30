const fs = require("fs");
const path = require("path");
const { PrismaPg } = require("@prisma/adapter-pg");
const { Pool } = require("pg");
const dotenv = require("dotenv");

dotenv.config();

const connectionString = process.env.DATABASE_URL || "";
const isServerless = Boolean(process.env.VERCEL);

const adapter = new PrismaPg(
  new Pool({
    connectionString,
    max: Number(process.env.PG_POOL_MAX) || (isServerless ? 1 : 10),
    idleTimeoutMillis: isServerless ? 5_000 : 30_000,
    connectionTimeoutMillis: 5_000
  })
);

const globalForPrisma = global;

function getGeneratedClientFingerprint() {
  try {
    const clientEntry = path.join(__dirname, "../../node_modules/.prisma/client/index.js");
    return String(fs.statSync(clientEntry).mtimeMs);
  } catch {
    return "0";
  }
}

function loadPrismaClientClass() {
  const clientEntry = require.resolve("@prisma/client");
  delete require.cache[clientEntry];

  const clientDir = path.dirname(clientEntry);
  for (const cachedPath of Object.keys(require.cache)) {
    if (cachedPath.startsWith(clientDir)) {
      delete require.cache[cachedPath];
    }
  }

  return require("@prisma/client").PrismaClient;
}

const createPrismaClient = () =>
  new (loadPrismaClientClass())({
    adapter,
    log: ["warn", "error"]
  });

const clientFingerprint = getGeneratedClientFingerprint();

if (
  globalForPrisma.prisma &&
  globalForPrisma.prismaClientFingerprint &&
  globalForPrisma.prismaClientFingerprint !== clientFingerprint
) {
  void globalForPrisma.prisma.$disconnect?.();
  globalForPrisma.prisma = undefined;
}

const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (!globalForPrisma.prisma) {
  globalForPrisma.prisma = prisma;
  globalForPrisma.prismaClientFingerprint = clientFingerprint;
}

module.exports = prisma;
