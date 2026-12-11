import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { protectedRoutePatterns } from "@/lib/auth-routes";
import { buildContentSecurityPolicy } from "@/lib/security/content-security-policy";

const isProtectedRoute = createRouteMatcher([...protectedRoutePatterns]);
const contentSecurityPolicy = buildContentSecurityPolicy({
  clerkPublishableKey: process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
  sentryDsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  isDevelopment: process.env.NODE_ENV === "development",
});

const authenticate = clerkMiddleware(async (auth, req) => {
  if (isProtectedRoute(req)) {
    await auth.protect();
  }
});

export default async function proxy(request: NextRequest, event: NextFetchEvent) {
  const response = (await authenticate(request, event)) ?? NextResponse.next();
  response.headers.set("Content-Security-Policy", contentSecurityPolicy);
  return response;
}

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
    "/__clerk/(.*)",
  ],
};
