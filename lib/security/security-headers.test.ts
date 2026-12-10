import { describe, expect, it } from "vitest";
import { buildSecurityHeaders } from "./security-headers";

describe("security headers", () => {
  it("sets only the baseline security headers globally outside production", () => {
    const [global] = buildSecurityHeaders({ isProduction: false });

    expect(global).toEqual({
      source: "/(.*)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "no-referrer" },
        {
          key: "Permissions-Policy",
          value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()",
        },
      ],
    });
  });

  it("adds HSTS with subdomains in production", () => {
    const [global] = buildSecurityHeaders({ isProduction: true });
    const [nonProductionGlobal] = buildSecurityHeaders({ isProduction: false });

    expect(global).toEqual({
      source: "/(.*)",
      headers: [
        ...nonProductionGlobal.headers,
        {
          key: "Strict-Transport-Security",
          value: "max-age=63072000; includeSubDomains",
        },
      ],
    });
  });

  it.each([false, true])("scopes no-store to authenticated routes (production: %s)", (isProduction) => {
    const [global, ...authenticated] = buildSecurityHeaders({ isProduction });

    expect(global.headers.some(({ key }) => key.toLowerCase() === "cache-control")).toBe(false);
    expect(authenticated).toEqual(
      ["/app/:path*", "/beta-acknowledgements", "/operator/:path*"].map((source) => ({
        source,
        headers: [{ key: "Cache-Control", value: "private, no-store, max-age=0" }],
      })),
    );
  });

  it.each([false, true])("sets each header once per rule (production: %s)", (isProduction) => {
    for (const { headers } of buildSecurityHeaders({ isProduction })) {
      const keys = headers.map(({ key }) => key.toLowerCase());
      expect(new Set(keys).size).toBe(keys.length);
    }
  });
});
