/** Browsers report where a request came from. Older ones only send an origin. */
export function isSameOriginRequest(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  return site
    ? site === "same-origin"
    : request.headers.get("origin") === new URL(request.url).origin;
}

/** For signed-in responses that no cache or other site may hold. */
export const PRIVATE_RESPONSE_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
};
