const { PrismaPg } = require("@prisma/adapter-pg");
const { Pool } = require("pg");
const dotenv = require("dotenv");

dotenv.config();

const connectionString = process.env.DATABASE_URL || "";

const adapter = new PrismaPg(
  new Pool({
    connectionString
  })
);

const globalForPrisma = global;

const createPrismaClient = () =>
  new (require("@prisma/client").PrismaClient)({
    adapter,
    log: ["warn", "error"]
  });

const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (!globalForPrisma.prisma) {
  globalForPrisma.prisma = prisma;
}

module.exports = prisma;
