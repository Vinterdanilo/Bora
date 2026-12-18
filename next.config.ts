import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    // Upload de imagem do evento (limite de 5 MB validado no servidor).
    serverActions: { bodySizeLimit: "6mb" },
  },
};

export default nextConfig;
