import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["sss-absensi.localhost"],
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
