import { NextRequest, type NextFetchEvent } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildContentSecurityPolicy, parseSentryIngestOrigin } from "./content-security-policy";

const sentryDsn = "https://public-key@ingest.example.test/42";
const clerkHost = "clerk.classtrace.example";
const clerkPublishableKey = `pk_live_${btoa(`${clerkHost}$`)}`;

describe("parseSentryIngestOrigin", () => {
  it.each([
    undefined,
    "",
    " \t ",
    "not a URL",
    "https://[malformed",
    "http://public-key@ingest.example.test/42",
    "javascript:alert(1)",
    "data:text/plain,example",
    "https://*.example.test/42",
    "https://ingest.example.test;frame-src/42",
    "https://ingest.example.test,other/42",
  ])("ignores invalid CSP sources (%s)", (dsn) => {
    expect(parseSentryIngestOrigin(dsn)).toBeNull();
  });

  it("returns only the HTTPS origin, preserving a non-default port", () => {
    expect(parseSentryIngestOrigin(`  ${sentryDsn}?query#fragment  `)).toBe(
      "https://ingest.example.test",
    );
    expect(parseSentryIngestOrigin("https://public-key@ingest.example.test:8443/42")).toBe(
      "https://ingest.example.test:8443",
    );
  });
});

describe("buildContentSecurityPolicy", () => {
  it("builds an exact production policy with a configured Clerk instance and Sentry", () => {
    expect(buildContentSecurityPolicy({ clerkPublishableKey, sentryDsn, isDevelopment: false })).toBe(
      [
        "default-src 'self'",
        "frame-ancestors 'none'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "img-src 'self' blob: data: https://img.clerk.com",
        "style-src 'self' 'unsafe-inline'",
        "script-src 'self' 'unsafe-inline' https://clerk.classtrace.example https://challenges.cloudflare.com https://*.protect.clerk.com",
        "connect-src 'self' https://clerk.classtrace.example https://*.protect.clerk.com:* https://clerk-telemetry.com https://ingest.example.test",
        "frame-src 'self' https://challenges.cloudflare.com https://*.protect.clerk.com",
        "worker-src 'self' blob:",
      ].join("; "),
    );
  });

  it.each([undefined, "pk_test_placeholder", `pk_test_${btoa("*.example.test$")}`, "pk_test_A"])(
    "omits unusable Clerk origins and unset Sentry (%s)",
    (publishableKey) => {
      const policy = buildContentSecurityPolicy({
        clerkPublishableKey: publishableKey,
        isDevelopment: false,
      });

      expect(policy.split("; ")).toContain(
        "connect-src 'self' https://*.protect.clerk.com:* https://clerk-telemetry.com",
      );
    },
  );

  it("allows eval for Next.js development and honors a development Clerk key", () => {
    const policy = buildContentSecurityPolicy({
      clerkPublishableKey: `pk_test_${btoa("instance.clerk.accounts.dev$")}`,
      isDevelopment: true,
    });

    expect(policy.split("; ")).toContain(
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://instance.clerk.accounts.dev https://challenges.cloudflare.com https://*.protect.clerk.com",
    );
    expect(policy).not.toContain("https://*.clerk.accounts.dev");
  });

  it("allows only Clerk development hosts for keyless development without a configured key", () => {
    const directives = buildContentSecurityPolicy({ isDevelopment: true }).split("; ");

    expect(directives).toContain(
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://*.clerk.accounts.dev https://challenges.cloudflare.com https://*.protect.clerk.com",
    );
    expect(directives).toContain(
      "connect-src 'self' https://*.clerk.accounts.dev https://*.protect.clerk.com:* https://clerk-telemetry.com",
    );
  });

  it.each([
    { clerkPublishableKey: undefined, isDevelopment: false },
    { clerkPublishableKey: "", isDevelopment: false },
    { clerkPublishableKey: "pk_test_placeholder", isDevelopment: true },
    { clerkPublishableKey, isDevelopment: false },
  ])("never uses the keyless development fallback otherwise (%o)", (options) => {
    expect(buildContentSecurityPolicy(options)).not.toContain("clerk.accounts.dev");
  });
});

describe("CSP with real Clerk middleware", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("sets an enforcing production policy on both public requests and auth redirects", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", clerkPublishableKey);
    vi.stubEnv("CLERK_SECRET_KEY", "sk_live_placeholder");
    vi.stubEnv("NEXT_PUBLIC_CLERK_SIGN_IN_URL", "/sign-in");
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", sentryDsn);
    const { default: proxy } = await import("../../proxy");
    const event = { waitUntil: vi.fn() } as unknown as NextFetchEvent;

    const publicResponse = await proxy(new NextRequest("https://classtrace.example/"), event);
    const protectedResponse = await proxy(
      new NextRequest("https://classtrace.example/app/feed", {
        headers: { "sec-fetch-dest": "document" },
      }),
      event,
    );

    expect(publicResponse.status).toBe(200);
    expect(protectedResponse.status).toBe(307);
    expect(protectedResponse.headers.get("location")).toMatch(/^https:\/\/classtrace\.example\/sign-in\?/);

    for (const response of [publicResponse, protectedResponse]) {
      const policy = response.headers.get("content-security-policy");
      expect(policy?.split("; ")).toEqual(
        expect.arrayContaining([
          "frame-ancestors 'none'",
          "object-src 'none'",
          "form-action 'self'",
          "connect-src 'self' https://clerk.classtrace.example https://*.protect.clerk.com:* https://clerk-telemetry.com https://ingest.example.test",
          "img-src 'self' blob: data: https://img.clerk.com",
          "frame-src 'self' https://challenges.cloudflare.com https://*.protect.clerk.com",
          "worker-src 'self' blob:",
        ]),
      );
      expect(policy).not.toMatch(/unsafe-eval|strict-dynamic|nonce-|vercel\.live|\*\.clerk-telemetry\.com/);
      expect(response.headers.has("content-security-policy-report-only")).toBe(false);
    }
  });
});
