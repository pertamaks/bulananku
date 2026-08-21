import { PrismaClient } from "@prisma/client";
import { PrismaD1 } from "@prisma/adapter-d1";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };
const d1ClientCache = new WeakMap<object, PrismaClient>();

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

export const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const d1 = getD1Binding();
    let client: PrismaClient;

    if (d1 && typeof d1 === "object") {
      let cached = d1ClientCache.get(d1 as object);
      if (!cached) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        cached = new PrismaClient({ adapter: new PrismaD1(d1 as any) });
        d1ClientCache.set(d1 as object, cached);
      }
      client = cached;
    } else {
      if (!globalForPrisma.prisma) {
        globalForPrisma.prisma = new PrismaClient();
      }
      client = globalForPrisma.prisma;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const value = (client as any)[prop];
    if (typeof value === "function") {
      return value.bind(client);
    }
    return value;
  },
});
