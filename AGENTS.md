# ClassTrace agent guide

This file is the compact operating contract for coding agents. Keep the project understandable to its human maintainer: small changes, boring architecture, direct evidence, and no invented product scope.

## Read first

1. Read this file.
2. Read [context/README.md](context/README.md).
3. Load only the task-relevant source-of-truth document:
   - Product/scope: `context/project-overview.md`
   - Auth, database, privacy, data flow: `context/architecture.md`
   - Implementation/testing conventions: `context/code-standards.md`
   - UI work: `DESIGN.md`, `context/ui-context.md`, and the relevant entry in `context/ui-registry.md`
   - Future product direction: `context/post-v1-roadmap.md`
4. Inspect the actual source and tests. Documentation is authoritative intent, not proof that the implementation matches it.

For Next.js-specific behavior, check the versioned guides under `node_modules/next/dist/docs/` before relying on memory.

## Product contract

ClassTrace is a teacher-first student evidence capture system:

```text
messy teacher capture → structured draft → teacher validation → organized student evidence
```

Protect these invariants:

- Saved evidence belongs to exactly one resolved roster student.
- Zero-student and multi-student captures cannot be saved.
- Teacher validation is required before permanent save.
- New evidence stores any teacher-reviewed Evidence note exactly as approved.
- Parsing is deterministic. Do not add generative AI.
- Evidence may contain one validated photo, an Evidence note, or both. Do not add multiple photos, audio, video, PDFs, arbitrary files, or a general attachment repository.
- Every roster student and evidence record is isolated to one teacher workspace.
- Every active student belongs to exactly one active class; capture remains global and student-specific.

Do not turn ClassTrace into a notebook, gradebook, SIS, IEP writer, parent communication tool, district/admin product, analytics platform, or surveillance system.

## Privacy contract

- Never log raw notes or photo bytes.
- Raw notes may be stored only in unapproved drafts. Never store them in evidence records, exports, timelines, reports, `localStorage`, or analytics.
- The only approved draft persistence is the workspace-scoped `EvidenceDraft` table plus encrypted IndexedDB copies of draft photos and unsynced work on the device that made them. Approval or deletion erases a draft's content, and no draft outlives seven days from capture. Sign-out clears the device copies.
- Unapproved photos stay on the device that added them. They reach the server only with approval.
- Do not send student notes or photos to external AI or telemetry services.
- Do not claim compliance, legal de-identification, district approval, or production safety.
- Use only the canonical fictional demo identities Jeremy, Stacy, Jeff, Mary,
  Nina, Caleb, Owen, Tessa, Jonah, Iris, Rowan, Eli, Lena, and Miles for
  student examples. Do not use real student names or `Jayden`.

## Architecture boundaries

- Client components own local interaction state only.
- Server Actions authenticate, map failures to safe typed results, and revalidate affected routes.
- Server/domain modules own validation, workspace predicates, transactions, and database writes.
- Prisma is server-only. Every protected query includes the authenticated workspace boundary.
- Same-workspace relations are enforced in both application predicates and database constraints.
- Active-class/student checks and dependent writes use the shared serializable transaction helper with bounded `P2034` retry.
- User-controlled inputs are bounded with `lib/validation/input-limits.ts` before database work.

## Working rules

- Make the smallest complete change that solves the request.
- Do not add dependencies, services, analytics, queues, jobs, billing, organization features, or product scope without explicit approval.
- Preserve unrelated user changes in a dirty worktree.
- Do not perform broad refactors while fixing an unrelated bug.
- Remove dead code made obsolete by the current change.
- Do not create progress diaries, numbered build specs, memory files, or duplicate context documents.
- Update a source-of-truth document only when its current behavior or rule changed.
- If documentation and implementation disagree, verify the implementation and fix the correct side; do not document accidental drift as intended design.

## Code and UI expectations

- Use kebab-case filenames for components and utilities; exported React components use PascalCase.
- Prefer direct domain modules over generic wrappers, barrels, registries, or speculative abstraction layers.
- Keep domain logic out of components and authentication/database logic out of clients.
- Reuse shared evidence, form, button, and route-state patterns before creating variants.
- Use semantic tokens from `app/globals.css`, visible focus states, labeled inputs, accessible errors, reduced-motion behavior, and clear destructive confirmations.
- Avoid generated-looking decoration, fake controls, excessive cards, broad transitions, placeholder copy, and comments that restate code.

## Verification

Run checks in proportion to risk. For a narrow change, run the directly
affected tests and lint the changed files; do not rerun the entire local suite
after every incremental fix. Pull-request CI is the merge gate and runs:

```bash
npm run lint
npm run test:coverage
npm run build
```

Run those full gates locally for broad or high-risk changes, release work, CI
troubleshooting, or when the user explicitly requests them.

Additional requirements:

- Parser/matcher changes need positive, unclear, and false-positive tests.
- Auth/database changes must prove workspace ownership.
- Schema/migration changes require Prisma validation and `npm run test:db` against an explicitly disposable database.
- Export/delete/archive changes must prove student/workspace scoping.
- UI changes need rendered interaction coverage for important behavior and a desktop/mobile accessibility check where practical.
- Do not claim a command passed unless it was actually run.

When reporting work, state files changed, behavior changed, checks run, anything not verified, and remaining risk. Do not claim production or compliance readiness.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
