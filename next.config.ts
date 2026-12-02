import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const nextConfig: NextConfig = {
  images: {
    // Images are served from our own worker/R2; no external optimizer is available.
    unoptimized: true,
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "6mb",
      // Proxy hostnames used by the Cloud preview panel in development.
      allowedOrigins: [
        "pv-8843e546094c-a37l-18b8bb8e-6e86-4d11-b10c-68ee39a012ab.freebuff.site",
        "localhost:3000",
      ],
    },
  },
  async headers() {
    const securityHeaders = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      {
        // Next.js ships inline RSC bootstrap scripts and the 3D hero needs eval
        // in development; in production unsafe-eval is locked down.
        key: "Content-Security-Policy",
        value: function () {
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
        }(),
      },
    ];
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
  // Hostnames used by this chat's Cloud preview panel (dev only).
  allowedDevOrigins: [
    "pv-8843e546094c-a37l-18b8bb8e-6e86-4d11-b10c-68ee39a012ab.freebuff.site",
    "6ctsw9d54w-3000.agent37.app",
  ],
};

export default nextConfig;

// Makes D1 / R2 bindings available to `next dev` through Wrangler's platform proxy.
// CSP: unsafe-eval allowed only in development; production locks it down (MED-06)
if (process.env.NODE_ENV === "development") {
  initOpenNextCloudflareForDev({ configPath: "./freebuff.wrangler.jsonc" });
}
