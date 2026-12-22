import type { NextConfig } from "next";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
const dynamicRemotePatterns: NonNullable<NextConfig["images"]>["remotePatterns"] = [];

if (apiBaseUrl) {
  try {
    const parsed = new URL(apiBaseUrl);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      dynamicRemotePatterns.push({
        protocol: parsed.protocol === "https:" ? "https" : "http",
        hostname: parsed.hostname,
        ...(parsed.port ? { port: parsed.port } : {}),
        pathname: "/**",
      });
    }
  } catch {
    // Bỏ qua nếu URL env chưa hợp lệ trong lúc build
  }
}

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
    remotePatterns: [
      { protocol: "https", hostname: "**.lhuminimart.id.vn", pathname: "/**" },
      { protocol: "https", hostname: "lhuminimart.id.vn", pathname: "/**" },
      { protocol: "https", hostname: "**.r2.dev", pathname: "/**" },
      { protocol: "https", hostname: "**.r2.cloudflarestorage.com", pathname: "/**" },
      { protocol: "http", hostname: "localhost", port: "8000", pathname: "/media/**" },
      { protocol: "http", hostname: "127.0.0.1", port: "8000", pathname: "/media/**" },
      ...dynamicRemotePatterns,
    ],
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
