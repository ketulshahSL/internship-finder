import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pdf-parse"],
  // Avoid strict Cache Components prerender rules that break client hooks
  cacheComponents: false,
};

export default nextConfig;
