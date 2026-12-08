import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["*.trycloudflare.com"],
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.public.blob.vercel-storage.com",
      },
    ],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "50mb",
      allowedOrigins: ["*.trycloudflare.com", "localhost:3000"],
    },
  },
  async headers() {
    return [
      {
        source: "/brana/vzkaz",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
      {
        source: "/vzkaz",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
      {
        source: "/na-kole/pro-provozovatele/:identifikator",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
};

export default nextConfig;
