import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  output: "standalone",
  compress: true,
  reactStrictMode: true,
  poweredByHeader: false,
  // Bắt buộc render metadata (<title>, canonical, meta robots, OG) ngay trong <head>
  // cho mọi crawler (Googlebot, Bingbot, AI bots) và đảm bảo notFound() trả HTTP 404 thật thay vì soft-404.
  htmlLimitedBots: /.*/,
  transpilePackages: [
    "@lhu-mini-mart/shared-types",
    "@lhu-mini-mart/lhu-delivery-engine",
    "@lhu-mini-mart/api-client",
  ],
  images: {
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
