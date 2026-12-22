export function parseSentryIngestOrigin(dsn: string | undefined): string | null {
  const value = dsn?.trim();
  if (!value) return null;

  try {
    const { protocol, origin } = new URL(value);
    // URL accepts some host characters that delimit or broaden CSP sources.
    return protocol === "https:" && origin !== "null" && !/[,;*]/.test(origin)
      ? origin
      : null;
  } catch {
    return null;
  }
}

function clerkFrontendApiOrigin(publishableKey: string | undefined): string | null {
  const encodedHost = /^pk_(?:test|live)_([A-Za-z0-9+/]+={0,2})$/.exec(
    publishableKey ?? "",
  )?.[1];
  if (!encodedHost) return null;

  try {
    // Clerk's publishable key encodes the instance hostname followed by a dollar sign.
    const hostname = /^([a-z0-9-]+(?:\.[a-z0-9-]+)+)\$$/i.exec(atob(encodedHost))?.[1];
    return hostname ? new URL(`https://${hostname}`).origin : null;
  } catch {
    return null;
  }
}

export function buildContentSecurityPolicy({
  clerkPublishableKey,
  sentryDsn,
  isDevelopment,
}: {
  clerkPublishableKey?: string;
  sentryDsn?: string;
  isDevelopment: boolean;
}): string {
  // Without a configured key, Clerk's development-only keyless mode creates a
  // temporary instance whose key lives in a browser cookie, so pin its host family.
  const clerkOrigin =
    clerkFrontendApiOrigin(clerkPublishableKey) ??
    (isDevelopment && !clerkPublishableKey ? "https://*.clerk.accounts.dev" : null);
  const sentryOrigin = parseSentryIngestOrigin(sentryDsn);
  const challengeOrigin = "https://challenges.cloudflare.com";
  const protectOrigin = "https://*.protect.clerk.com";

  const directives = {
    "default-src": ["'self'"],
    "frame-ancestors": ["'none'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "img-src": ["'self'", "blob:", "data:", "https://img.clerk.com"],
    "style-src": ["'self'", "'unsafe-inline'"],
    "script-src": [
      "'self'",
      "'unsafe-inline'",
      ...(isDevelopment ? ["'unsafe-eval'"] : []),
      clerkOrigin,
      challengeOrigin,
      protectOrigin,
    ],
    "connect-src": [
      "'self'",
      clerkOrigin,
      `${protectOrigin}:*`,
      "https://clerk-telemetry.com",
      sentryOrigin,
    ],
    "frame-src": ["'self'", challengeOrigin, protectOrigin],
    "worker-src": ["'self'", "blob:"],
  };

  return Object.entries(directives)
    .map(([directive, sources]) => [directive, ...sources.filter(Boolean)].join(" "))
    .join("; ");
}
