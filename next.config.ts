import type { NextConfig } from "next";

const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'self'",
      "object-src 'none'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      "connect-src 'self' https: wss:",
      "media-src 'self' blob: data: https:",
      "frame-src 'self' blob: https:",
      "worker-src 'self' blob:",
      "upgrade-insecure-requests",
    ].join("; "),
  },
];

const mediaHost = "https://pub-1a3f56944da6402ebe82f5a636698389.r2.dev";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async redirects() {
    return ["safety", "slides", "ready-slides", "logos", "decks", "people"].map((dir) => ({
      source: `/${dir}/:path*`,
      destination: `${mediaHost}/${dir}/:path*`,
      permanent: false,
    }));
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        source: "/logos/aa-import/:file(.*\\.zip)",
        headers: [{ key: "Content-Disposition", value: "attachment" }],
      },
      {
        source: "/logos/aa-import/:file(.*\\.mp4)",
        headers: [{ key: "Content-Disposition", value: "attachment" }],
      },
      {
        source: "/logos/cleaners/:file(.*\\.zip)",
        headers: [{ key: "Content-Disposition", value: "attachment" }],
      },
      {
        source: "/logos/cleaners/:file(.*\\.mp4)",
        headers: [{ key: "Content-Disposition", value: "attachment" }],
      },
      {
        source: "/safety/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/slides/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/ready-slides/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

export default nextConfig;