import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir:
    process.env.LOCAL_INTEGRATION === "1" ? ".next-integration" : ".next",
  devIndicators: false,
  experimental: {
    agentFeedback: true,
  },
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
