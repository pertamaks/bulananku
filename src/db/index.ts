import { drizzle } from "drizzle-orm/d1";
import { getRequestContext } from "@cloudflare/next-on-pages";
import * as schema from "./schema";

export type AppDb = ReturnType<typeof createDb>;

/**
 * Create a Drizzle D1 client from a D1Database binding.
 */
export function createDb(d1: D1Database) {
  return drizzle(d1, { schema });
}

/**
 * Get Drizzle D1 client for the current request context.
 */
export function getDb() {
  const { env } = getRequestContext();
  return createDb(env.DB);
}

export { schema };
