import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allows a side-by-side production build while `next dev` holds locks on
  // `.next` (Windows): NEXT_DIST_DIR=build-prod npm run build
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
};

export default nextConfig;
