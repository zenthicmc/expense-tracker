import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    agentFeedback: true,
    // Impor e-statement mengirim ratusan baris sekaligus; batas bawaan 1 MB.
    serverActions: { bodySizeLimit: "4mb" },
  },
  // Ikonnya menutupi tombol dan menu; pesan error tetap muncul.
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
  // Database lokal untuk pengembangan (WASM), tidak boleh ikut dibundel.
  serverExternalPackages: ["@electric-sql/pglite"],
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "same-origin" },
      ],
    }];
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
