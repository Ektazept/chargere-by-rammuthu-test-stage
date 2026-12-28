import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  images: {remotePatterns: process.env.SUPABASE_URL ? [new URL("/storage/v1/object/public/media/**",process.env.SUPABASE_URL)] : []},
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
