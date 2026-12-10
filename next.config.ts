import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";
import { buildSecurityHeaders } from "./lib/security/security-headers";

const allowedDevOrigin = process.env.CLASSTRACE_ALLOWED_DEV_ORIGIN?.trim();

const nextConfig: NextConfig = {
  ...(process.env.NODE_ENV !== "production" && allowedDevOrigin
    ? { allowedDevOrigins: [allowedDevOrigin] }
    : undefined),

  async headers() {
    return buildSecurityHeaders({
      isProduction: process.env.NODE_ENV === "production",
    });
  },

  experimental: {
    serverActions: {
      bodySizeLimit: "2mb",
    },
  },
};

export default withSentryConfig(nextConfig, {
  org: "personal-zo3",
  project: "classtrace",
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  widenClientFileUpload: true,
});
