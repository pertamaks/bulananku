import { PrismaClient } from "@prisma/client";
import { PrismaD1 } from "@prisma/adapter-d1";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function getD1Binding() {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { getRequestContext } = require("@cloudflare/next-on-pages");
    const ctx = getRequestContext();
    if (ctx?.env?.bulananku_db) return ctx.env.bulananku_db;
    if (ctx?.env?.DB) return ctx.env.DB;
  } catch {
    // Fallback if not inside Cloudflare request context
  }
  const g = globalThis as unknown as { bulananku_db?: unknown; DB?: unknown };
  return g.bulananku_db ?? g.DB;
}

function createPrismaClient() {
  const d1 = getD1Binding();
  if (d1) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const adapter = new PrismaD1(d1 as any);
    return new PrismaClient({ adapter });
  }
  return new PrismaClient();
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
