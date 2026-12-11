# Stage 1 privacy and security hardening plan

Scope: universal hardening that is worth doing regardless of district adoption. Retains the existing SaaS architecture. Excludes district-specific infrastructure, paid service upgrades, and pilot-specific changes. Requires no new dependencies and preserves current functionality and UX.

Status: Tasks 1–4 implemented. Task 5 is optional and deferred.

## Decisions already made

Items from the earlier Stage 1 draft that were cut or demoted after checking the codebase against "genuine privacy/security risk vs. unnecessary complexity":

- **Cut: full-workspace ZIP/photo export.** Not a vulnerability. It would add a dependency or custom binary streaming plus memory risk for large photo sets. Single-student CSV export (`lib/evidence/export-student-evidence.ts`) and printable reports already exist. Revisit when real offboarding demands it.
- **Cut: removing or hiding `schoolLocalId`.** Already nullable and optional everywhere (`prisma/schema.prisma`, `lib/import/parse-roster-import.ts`, exports, reports). Removal is migration and test churn without fixing a vulnerability; teachers can leave it blank.
- **Cut: runtime logging refactor.** An audit of `console.*` in `app/`, `actions/`, `lib/`, and `components/` found only four error-logging sites (`instrumentation.ts`, `lib/monitoring/capture-operational-error.ts`, `actions/error-reporting.ts`, `lib/feedback/feedback-delivery.ts`). All emit allowlisted metadata without notes, student IDs, or payloads.
- **Simplified: CSP is non-strict and integrated with Clerk middleware.** Per-request nonces would force public pages (`/`, `/privacy`, `/terms`, `/demo`) to render dynamically and complicate inline print styles (`components/reports/evidence-report-body.tsx`) and Clerk's UI.
- **Demoted to optional: teacher display name on printed reports.** A report UX refinement, not a security fix.

## Task 1 (priority 1): remove free-text search from `/app/feed` URLs

**Risk:** Teachers type student names, behavior terms, and tags into Feed search. `app/app/feed/page.tsx` and `components/dashboard/evidence-feed.tsx` encode `?q=` in the URL, exposing search terms in Vercel access logs, browser history, and network proxies.

**Design (matches Explore Evidence):**

- Add a workspace-scoped Server Action (e.g. `queryEvidenceFeed` in `actions/evidence.ts`) wrapping the existing `getEvidenceFeedPageForWorkspace`, with a new allowlisted Sentry operation in `lib/monitoring/sentry-privacy.ts`.
- Update `EvidenceFeed` and `components/dashboard/evidence-feed-controls.tsx` so search submit, clear, and Newer/Older pagination run through the Server Action in client state instead of `router.push("/app/feed?q=...")`.
- Stop reading or redirecting `q` or `page` from `searchParams` in `app/app/feed/page.tsx`. Keep `?student=<cuid>` for "Capture for [Student]" links (opaque CUID, no PII).
- Update `context/architecture.md` to say Feed search no longer enters the URL.

**UX trade-off:** Refreshing `/app/feed` resets to the unfiltered feed (same as Explore Evidence). Interactive search, pagination, focus, and screen-reader announcements are unchanged.

**Acceptance criteria:**

- Submitting a search or changing Feed pages never adds `q` or `page` to `window.location.search`.
- Navigating directly to `/app/feed?q=sensitive` ignores `q` and loads the default unfiltered page 1 without echoing `sensitive` into the UI or a redirect URL.
- `?student=<validId>` still pre-targets quick capture; invalid IDs still return the existing safe message.
- Saving or deleting evidence while a search or page is active refreshes the active view correctly.
- Unit tests cover the new Server Action (auth and beta-gate fail closed, workspace scoping, error mapping). Rendered `EvidenceFeed` tests verify search, pagination, clear, empty state, and `aria-live` announcements without URL mutation.

## Task 2 (priority 1): remove search, topic, and tag filters from student timeline and report URLs

**Risk:** `app/app/students/[studentId]/page.tsx` and `app/app/students/[studentId]/report/page.tsx` encode `q`, `topic`, `tag`, `type`, `from`, and `to` in the URL next to the student ID via `lib/evidence/student-timeline-query.ts`.

**Design (keeps the dedicated `/report` route and filtered-print UX):**

- Add workspace-scoped Server Actions (`queryStudentTimeline`, `queryStudentReport`) reusing `getStudentTimelineRecordsForWorkspace` and `getStudentReportRecordsForWorkspace`, with allowlisted Sentry operations in `lib/monitoring/sentry-privacy.ts`.
- Update `components/students/student-timeline-page.tsx` so search, filter drawer apply/clear, "Most noted" `#tag` chips (buttons instead of `<Link href="?tag=...">`), and pagination call `queryStudentTimeline` in client state.
- Update `components/students/student-report-filters.tsx` and `components/students/student-report-page.tsx` so applying or clearing filters calls `queryStudentReport` in client state, preserving the `StudentReportUnappliedFiltersProvider` print guard.
- **Timeline to filtered report handoff:** on "Print filtered report", write a small, single-use filter handoff to `sessionStorage` (keyed by workspace ID and student ID, validated with the existing normalizer, consumed and deleted when `/app/students/[studentId]/report` mounts), then navigate to the clean report URL. Add the key to sign-out cleanup in `lib/evidence/temporary-draft-cleanup.ts`. If `sessionStorage` is unavailable, `/report` falls back to the unfiltered report.
- Remove URL query parsing and serialization from the two route pages and delete URL-serialization helpers that become unused.

**UX trade-off:** Refreshing a filtered timeline or report resets to the unfiltered view. URLs and history contain no search terms, topics, or tags, and "Print filtered report" stays one click.

**Acceptance criteria:**

- Searching, applying filters, clicking a "Most noted" tag chip, paginating the timeline, or filtering a report never writes `q`, `topic`, `tag`, `type`, `from`, or `to` to the URL.
- "Print filtered report" on a filtered timeline opens `/app/students/[studentId]/report` with exactly those filters applied and immediately removes the one-shot `sessionStorage` entry.
- Signing out clears any pending handoff entry, including across tabs via the existing cleanup broadcast.
- `/app/students/[studentId]?q=sensitive` and `/app/students/[studentId]/report?tag=behavior` ignore the params and load the unfiltered view.
- The unapplied-filter print warning still blocks stale prints until filters are applied or cleared.
- Domain and action tests verify workspace scoping and invalid-student handling. Rendered tests cover timeline filtering, tag chips, handoff consumption, and report filtering.

## Task 3 (priority 2): baseline HTTP security headers and authenticated `no-store`

**Risk:** Shared classroom browsers and proxies can cache authenticated HTML/RSC responses (including the active roster loaded by `app/app/layout.tsx`), and the app lacks baseline clickjacking, MIME-sniffing, referrer-leak, and HSTS protections.

**Design:** a small pure header-builder (e.g. `lib/security/security-headers.ts`) wired into `headers()` in `next.config.ts`:

- All routes (`/(.*)`):
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: no-referrer`
  - `Permissions-Policy: camera=(self), microphone=(), geolocation=(), payment=(), usb=()` (`camera=(self)` keeps mobile photo capture working)
  - `Strict-Transport-Security: max-age=63072000; includeSubDomains` (production only, so local HTTP dev is unaffected)
- Authenticated routes (`/app/:path*`, `/beta-acknowledgements`, `/operator/:path*`): `Cache-Control: private, no-store, max-age=0`
- Keep the explicit `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff` on `app/app/evidence/[evidenceId]/photo/route.ts` as defense in depth.

**Acceptance criteria:**

- Unit tests verify exact header rules for public vs. authenticated routes and production vs. non-production (HSTS omitted in dev).
- After `next build`, response headers on `/`, `/app/feed`, `/beta-acknowledgements`, `/operator`, and `/app/evidence/[id]/photo` match expectations, with no regressions to Clerk redirects, photo loading, or static asset caching (`/_next/static/*`).

## Task 4 (priority 2): Clerk-integrated Content Security Policy

**Risk:** Without CSP, a future XSS or compromised client script could exfiltrate student notes or photos to arbitrary hosts, or frame the app.

**Design:** `proxy.ts` sets a ClassTrace-owned, non-strict policy on Clerk middleware responses using `lib/security/content-security-policy.ts`.

- `frame-ancestors 'none'`
- `object-src 'none'`
- `base-uri 'self'`
- `form-action 'self'`
- `img-src 'self' blob: data:` (keeps local `blob:` photo draft previews and authenticated WebP images)
- `style-src 'self' 'unsafe-inline'` (keeps Tailwind/Clerk styles and `@page` print CSS)
- `connect-src 'self'` plus the configured Clerk Frontend API, Clerk Protect, the exact Clerk SDK telemetry host, and the Sentry ingest origin derived from `NEXT_PUBLIC_SENTRY_DSN` when configured
- `frame-src https://www.youtube-nocookie.com` (keeps click-to-load video on `/demo`)
- The policy explicitly allows Clerk's documented Turnstile and Protect script and frame sources, Clerk images, and blob workers.

**Acceptance criteria:**

- Unit tests verify directive assembly with and without `NEXT_PUBLIC_SENTRY_DSN` (a malformed DSN is ignored and never throws) and confirm `frame-ancestors 'none'` and `object-src 'none'`.
- Manual or Playwright check across `/`, `/demo` (play the YouTube embed), `/sign-in`, `/app/feed` (capture a note, local photo preview, save), `/app/explore`, and `/app/students/[id]/report` (print) shows zero CSP violations in the console.
- Public pages stay statically built; confirm `npm run build` output does not unexpectedly force them dynamic.

## Task 5 (optional, low priority, not a security fix): teacher display name on printed reports

Include only if wanted now; safe to defer to pilot prep.

- Replace the hardcoded `"Teacher"` fallback in `lib/auth/get-current-workspace.ts` (or the report data loaders) with the Clerk profile name when available, and render `Prepared by <name>` in `components/reports/evidence-report-body.tsx`, falling back to `Prepared by the teacher`.
- **Acceptance:** reports show the teacher name when set in Clerk and fall back gracefully when absent; workspace isolation and report counts are unchanged.

## Remaining uncertainties and unverified assumptions

1. **Clerk 7.5.2 CSP at runtime.** The installed merge preserves standalone `'none'`, combines frame sources, and supports `reportOnly`. The production header from the built-in option included the Clerk Frontend API, Turnstile, and Sentry ingest, with `'unsafe-eval'` omitted. It also permitted arbitrary HTTP(S) scripts and wildcard Clerk telemetry connections and omitted Clerk Protect. The ClassTrace-owned fallback limits script hosts, allows only the exact Clerk SDK telemetry origin, and explicitly includes the [documented Protect sources](https://clerk.com/docs/guides/secure/best-practices/csp-headers). A Playwright pass against the Clerk development instance, under both `next dev` and `next build`/`next start`, recorded zero CSP violations on `/`, `/demo` (YouTube embed), `/sign-in`, `/sign-up` (Clerk widget), `/app` capture with a local photo preview and save, the saved photo reloading from `/app/evidence/[id]/photo`, `/app/explore`, `/app/roster`, the student CSV export, and the student report in print media. Not yet exercised: a real invitation ticket, an interactive Turnstile challenge, and a Vercel deployment.
2. **`Cache-Control` on App Router RSC navigations.** Verify during Task 3 that `private, no-store, max-age=0` on `/app/:path*` does not cause double-fetches or interfere with Clerk handshake redirects, and that it overrides defaults on real responses.
3. **Tests coupled to URL search params.** `app/app/routing.test.tsx`, `components/dashboard/evidence-feed.test.tsx`, `app/app/students/[studentId]/page.test.tsx`, and any `e2e/` specs probably assert `?q=` / `?tag=` today. Expect targeted updates alongside Tasks 1 and 2.
4. **Refresh and back-button behavior.** Removing `q` and `tag` from URLs means Refresh or Back returns to the unfiltered Feed or Timeline (as Explore does). Confirm this trade-off before Tasks 1 and 2.
5. **Sentry IP inference.** `lib/monitoring/sentry-privacy.ts` sets `ip_address: null`, but Sentry ingestion can still infer IP from the transport connection unless "Prevent Storing of IP Addresses" is enabled in the Sentry project settings (outside the repo).
