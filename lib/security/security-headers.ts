import type { NextConfig } from "next";
import { routes } from "../routes";

export type SecurityHeaderRule = Awaited<
  ReturnType<NonNullable<NextConfig["headers"]>>
>[number];

export function buildSecurityHeaders({
  isProduction,
}: {
  isProduction: boolean;
}): SecurityHeaderRule[] {
  const baselineHeaders = [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "no-referrer" },
    {
      key: "Permissions-Policy",
      value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()",
    },
  ];

  if (isProduction) {
    baselineHeaders.push({
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains",
    });
  }

  const authenticatedSources = [
    `${routes.app}/:path*`,
    routes.betaAcknowledgements,
    `${routes.operator}/:path*`,
  ];

  return [
    { source: "/(.*)", headers: baselineHeaders },
    ...authenticatedSources.map((source) => ({
      source,
      headers: [{ key: "Cache-Control", value: "private, no-store, max-age=0" }],
    })),
  ];
}
