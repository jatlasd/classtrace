# ClassTrace

ClassTrace is a teacher-first student evidence capture app. It helps an individual teacher turn a quick classroom observation into a structured draft, review it, and save trustworthy evidence to one roster student.

```text
quick capture → deterministic draft → teacher review → saved evidence → Explore/timeline/report
```

ClassTrace is currently an invitation-only limited beta for fictional or synthetic student information only. It is not represented as production-ready, compliant, district-approved, or suitable as a system of record.

## Product

- Organizes a teacher-owned roster by class.
- Captures text notes from one global Capture page, for one student or the same note for several. Each student gets a separate draft.
- Resolves exactly one roster student before evidence can be saved.
- Uses deterministic parsing to suggest structured fields.
- Requires teacher approval before permanent save, in review or, for a simple note or photo about one student, straight from the composer.
- Finds saved evidence by typing or filtering in Explore and on each student's page, and prints what was found as a report. One student's whole record exports as CSV.
- Supports permanent evidence deletion, plus archive/restore for students and classes and permanent delete for students.

ClassTrace is not a gradebook, SIS, IEP writer, parent communication tool, admin dashboard, analytics product, file repository, or generative-AI system.

## Core data boundaries

- Every saved evidence record belongs to exactly one student in the authenticated teacher workspace.
- Teacher validation is required before evidence becomes permanent.
- New evidence stores the teacher-approved Evidence note and reviewed structured fields.
- Unapproved drafts and their photos are encrypted in the teacher's browser with a code the server never receives. The server holds only the encrypted copy, for at most seven days, so the teacher can finish on another device. Approval or deletion erases it.
- Raw capture text is never sent to the server in readable form, or stored in evidence records, logs, exports, timelines, or reports.
- Parsing is deterministic and does not call an AI service.

These are engineering boundaries, not claims of FERPA compliance or district approval. See [context/architecture.md](context/architecture.md) for the complete data flow and privacy contract.

## Stack

- Next.js 16 and React 19
- TypeScript and Tailwind CSS
- Clerk authentication
- Prisma 7 with PostgreSQL
- Resend for outbound beta-support email
- Sentry for privacy-scrubbed error monitoring and sampled tracing
- Vitest, Testing Library, and Playwright

The `package.json` overrides for Next.js transitive `postcss` and `sharp`
dependencies keep those bundled packages on security-patched versions until the
framework's pinned dependency versions catch up.

## Local development

Prerequisites:

- Node.js 22 (see `.nvmrc`)
- npm
- PostgreSQL
- Clerk
- Resend
- Sentry

Install dependencies and create local configuration:

```bash
npm install
```

Copy `.env.example` to `.env.local`, replace every placeholder, and make sure `DATABASE_URL` points to the intended development database. Then apply the committed migrations and start the app. For the shared hosted database, follow [Database migrations](#database-migrations) first.

```bash
npm run db:migrate:deploy
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

The default `onboarding@resend.dev` sender can deliver only to the email associated with the Resend account. The feedback form uses the teacher's contact email as `reply-to`; it never replaces the configured sender or recipient.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start the development server |
| `npm run lint` | Run ESLint |
| `npm run test` | Run the normal test suite |
| `npm run test:coverage` | Run the coverage-enforced test suite |
| `npm run test:e2e` | Run Clerk-authenticated Playwright visual QA |
| `npm run test:e2e:drafts` | Run the two-browser draft test on a database and server made for that run |
| `npm run test:db` | Reset a disposable database, replay migrations, and run integration tests |
| `npm run build` | Create a production build |
| `npm run db:migrate` | Create a migration against a disposable local database; never use it on a hosted database |
| `npm run db:migrate:deploy` | Apply committed migrations to a new or existing database |
| `npm run db:studio` | Open Prisma Studio |

`npm run test:db` is deliberately opt-in and destructive. It requires a separate `TEST_DATABASE_URL`, refuses the configured `DATABASE_URL`, and requires `TEST_DATABASE_RESET_ALLOWED=1`.

For authenticated visual QA, set `E2E_CLERK_USER_EMAIL` to an existing user in the configured Clerk development instance and install Chromium once with `npx playwright install chromium`. The Playwright setup project signs that user in through Clerk, writes ignored reusable state under `playwright/.auth/`, and then opens the protected Settings page headlessly.

`npm run test:e2e:drafts` captures on one browser and finishes on another, against the real server. It is not part of `npm run test:e2e`, because it needs an account without drafts and makes a draft code. The script creates an empty PostgreSQL database in a temporary folder, starts its own Next.js server on a free port, and deletes both afterwards. It shares only the Clerk development instance and its test user; every other setting in your `.env` files is blanked. It stops without running the test if it cannot prove that it reached its own database and server, or if another development server is running in this folder.

It needs PostgreSQL's `initdb` and `postgres` programs, version 18 as in CI. An installed PostgreSQL is found by itself. To avoid installing one, unpack a copy outside this project and name its folder:

```bash
npm install --prefix ~/.cache/classtrace-postgres @embedded-postgres/linux-x64@18.7.0-beta.19
export E2E_POSTGRES_BIN=~/.cache/classtrace-postgres/node_modules/@embedded-postgres/linux-x64/native/bin
```

CI runs install, lint, coverage-enforced tests, and a production build. A second job runs the database integration tests against a disposable PostgreSQL.

## Database migrations

Nothing applies migrations automatically: not CI, the build, or a Vercel deployment. After pulling a new migration, apply it to each database that needs it.

### Existing hosted development database

Use `npm run db:migrate:deploy` for `classtrace_dev`. It applies only pending migrations and never resets data.

**Do not run `npm run db:migrate`, `prisma migrate reset`, or `prisma db push` against it.** Its migration history has a known, harmless mismatch: `20260714000000_add_operator_action_audit` and `20260821000000_add_evidence_photos` were edited after they were applied there, and an early draft of the photo migration left two extra `EvidencePhoto` indexes. `db:migrate` treats this as drift, refuses to continue, and points to a reset that would delete all data. Leave the recorded checksums and the extra indexes alone.

1. Create a Neon restore point.
2. Copy the direct connection string from Neon, the one without `-pooler` in the host. Load it for this shell only:

   ```bash
   read -rs DATABASE_URL && export DATABASE_URL
   ```

3. Confirm that the target is `classtrace_dev` in the `classtrace-nonproduction` project and that only the expected migrations are pending. Read their SQL. The command exits with an error code while migrations are pending.

   ```bash
   npx prisma migrate status
   ```

4. Apply them once, check the status again, and clear the variable:

   ```bash
   npm run db:migrate:deploy
   npx prisma migrate status
   unset DATABASE_URL
   ```

5. Check that existing records are intact, then save and reopen one fictional evidence record in the app.

If the pending list is unexpected or a migration fails, stop. Do not reset the database, edit a committed migration, or mark one resolved without checking the actual schema.

### Creating a migration

Run `npm run db:migrate` with `DATABASE_URL` set to a disposable local PostgreSQL database, then commit the generated SQL. Never edit a migration after it has been applied to a shared database; add a new one.

Production follows the [release procedure](context/architecture.md#production-migration-and-release-procedure).

## Repository

| Path | Purpose |
|---|---|
| `app/` | Routes, layouts, and route boundaries |
| `components/` | Product UI and shared primitives |
| `actions/` | Authenticated Server Actions |
| `lib/` | Domain logic, ownership-scoped data access, and tests |
| `prisma/` | Schema and committed migrations |
| `scripts/` | Explicit development and test utilities |
| `context/` | Current product, architecture, code, and UI documentation |

Start with [context/README.md](context/README.md). Coding agents should also follow [AGENTS.md](AGENTS.md).

## Deployment

Configure the applicable Clerk, operator, Resend, Sentry, and `DATABASE_URL` variables in each Vercel environment. Keep Resend values and `SENTRY_AUTH_TOKEN` server-only. Sentry's `NEXT_PUBLIC_SENTRY_DSN` is public by design; `SENTRY_AUTH_TOKEN` is required at build time for readable production source maps. Before sending feedback to a recipient other than the Resend account email, configure a verified sending domain and a domain-restricted API key.

For a release:

```bash
npm run db:migrate:deploy
npm run build
npm run start
```

The environment matrix, migration procedure, smoke checks, rollback steps, and current limited-beta recovery boundary are maintained in [context/architecture.md](context/architecture.md#deployment-contract).
