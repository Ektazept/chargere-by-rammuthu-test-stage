import { supabaseUrl } from "./utils/supabase/config";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir:
    process.env.LOCAL_INTEGRATION === "1" ? ".next-integration" : ".next",
  devIndicators: false,
  images: {
    unoptimized: supabaseUrl?.startsWith("http://127.0.0.1:") ?? false,
    remotePatterns: supabaseUrl
      ? [new URL("/storage/v1/object/public/media/**", supabaseUrl)]
      : [],
  },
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
