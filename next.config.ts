import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Mandatory Stage 1 -> Stage 2 portability: identical artifact deploys to Vercel,
  // Cloudflare OpenNext, or a $5/mo Singapore VPS (Docker/Coolify/Dokploy).
  output: "standalone",
  outputFileTracingIncludes: {
    "/*": ["./config/dhaka-42-thanas.geojson"],
  },
  images: {
    // Prevents exhausting Vercel Hobby's 5,000 image optimization limit & avoids vendor lock-in.
    // Client-side browser-image-compression compresses uploads to WebP (<250 KB) before R2 PUT.
    unoptimized: true,
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
        ],
      },
    ];
  },
};

export default nextConfig;
