import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Avoid strict Cache Components prerender rules that break client hooks
  cacheComponents: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
