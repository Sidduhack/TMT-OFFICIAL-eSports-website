import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const nextConfig: NextConfig = {
  images: {
    // Images are served from our own Worker/R2; no external optimizer is available.
    unoptimized: true,
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "6mb",
      // Local development only. Production requests remain same-origin.
      allowedOrigins: ["localhost:3000", "127.0.0.1:3000"],
    },
  },
  async headers() {
    const securityHeaders = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      {
        key: "Content-Security-Policy",
        value: (() => {
          const isDev = process.env.NODE_ENV === "development";
          const scriptSrc = isDev
            ? "'self' 'unsafe-inline' 'unsafe-eval'"
            : "'self' 'unsafe-inline'";
          return [
            "default-src 'self'",
            "script-src " + scriptSrc,
            "style-src 'self' 'unsafe-inline'",
            "img-src 'self' data: blob:",
            "font-src 'self' data:",
            "connect-src 'self'",
            "frame-ancestors 'none'",
            "base-uri 'self'",
            "form-action 'self'",
          ].join("; ");
        })(),
      },
    ];
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
  allowedDevOrigins: ["localhost", "127.0.0.1"],
};

export default nextConfig;

// Use the repository's local Cloudflare bindings; no third-party preview config.
initOpenNextCloudflareForDev({ configPath: "./wrangler.dev.jsonc" });
