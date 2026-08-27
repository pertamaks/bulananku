import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "edge";

export async function GET() {
  const SYMBOL = Symbol.for("__cloudflare-request-context__");

  type CloudflareCtx = {
    env?: Record<string, unknown>;
    cf?: unknown;
    ctx?: unknown;
  };

  const rawCtx = (globalThis as unknown as Record<symbol, CloudflareCtx | undefined>)[SYMBOL];

  const envKeys = rawCtx?.env ? Object.keys(rawCtx.env) : null;
  const hasDB = !!(rawCtx?.env?.DB);
  const hasBulananku = !!(rawCtx?.env?.bulananku_db);

  // Juga coba getOptionalRequestContext (tidak throw jika null)
  let optionalCtxKeys: string[] | null = null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { getOptionalRequestContext } = require("@cloudflare/next-on-pages");
    const optCtx = getOptionalRequestContext();
    optionalCtxKeys = optCtx?.env ? Object.keys(optCtx.env) : [];
  } catch (e) {
    optionalCtxKeys = [`ERROR: ${e}`];
  }

  return NextResponse.json({
    rawCtxFound: !!rawCtx,
    envKeys,
    hasDB,
    hasBulananku,
    optionalCtxKeys,
    NEXT_RUNTIME: process.env.NEXT_RUNTIME,
  });
}
