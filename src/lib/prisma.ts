import { PrismaD1 } from "@prisma/adapter-d1";
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };
const d1ClientCache = new WeakMap<object, PrismaClient>();

// Set by @cloudflare/next-on-pages on each request (Symbol.for so copies match).
const CLOUDFLARE_CONTEXT = Symbol.for("__cloudflare-request-context__");

type D1Like = object;

function getD1Binding(): D1Like | undefined {
  const ctx = (
    globalThis as unknown as Record<
      symbol,
      { env?: { DB?: D1Like; bulananku_db?: D1Like } } | undefined
    >
  )[CLOUDFLARE_CONTEXT];

  if (ctx?.env?.DB) return ctx.env.DB;
  if (ctx?.env?.bulananku_db) return ctx.env.bulananku_db;

  const g = globalThis as unknown as { DB?: D1Like; bulananku_db?: D1Like };
  return g.DB ?? g.bulananku_db;
}

function isEdgeRuntime(): boolean {
  return process.env.NEXT_RUNTIME === "edge";
}

function createClient(): PrismaClient {
  const d1 = getD1Binding();
  if (d1) {
    let cached = d1ClientCache.get(d1);
    if (!cached) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      cached = new PrismaClient({ adapter: new PrismaD1(d1 as any) });
      d1ClientCache.set(d1, cached);
    }
    return cached;
  }

  // Never fall back to file-SQLite PrismaClient on the edge — that yields:
  // "In order to run Prisma Client on edge runtime, either Use Prisma Accelerate
  // or Use Driver Adapters"
  if (isEdgeRuntime()) {
    throw new Error(
      "D1 binding `DB` is missing. Ensure wrangler.jsonc d1_databases is applied to this Pages deployment (Settings → Bindings, or redeploy so wrangler.jsonc is picked up).",
    );
  }

  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = new PrismaClient();
  }
  return globalForPrisma.prisma;
}

export const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = createClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const value = (client as any)[prop];
    if (typeof value === "function") {
      return value.bind(client);
    }
    return value;
  },
});
