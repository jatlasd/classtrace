# Architecture

## System shape

ClassTrace is one Next.js application with server-rendered routes, focused Client Components, Clerk authentication, Prisma, and PostgreSQL.

```text
browser
  → Next.js route or Server Action
    → Clerk session → current teacher workspace
      → domain validation and ownership-scoped query
        → Prisma → PostgreSQL
```

There is no separate API service, job queue, analytics pipeline, general file service,
AI service, or shared district identity layer. The two narrow external paths
are Settings feedback sent through Resend to the configured operator and
privacy-scrubbed application errors and sampled traces sent to Sentry.

## HTTP response headers

Next.js applies `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
`Referrer-Policy: no-referrer`, and a `Permissions-Policy` that allows same-origin
camera access and disables microphone, geolocation, payment, and USB. Production
also sends `Strict-Transport-Security: max-age=63072000; includeSubDomains`
without `preload`.

The authenticated route boundary (`/app/:path*`, `/beta-acknowledgements`, and
`/operator/:path*`) sets `Cache-Control: private, no-store, max-age=0`. The
evidence photo handler also sets its own `Cache-Control: private, no-store` and
`X-Content-Type-Options: nosniff`.

`proxy.ts` adds an enforcing, non-strict Content Security Policy to the
responses handled by Clerk middleware. The policy limits data exfiltration
through connections, image loads, and form submissions. It disallows framing
the app and loading objects, restricts base URLs and forms to the same origin,
and limits framed content to the app, the demo player, and Clerk challenges.
Connections include the configured Clerk Frontend API, Clerk Protect, the
Clerk SDK telemetry endpoint, and the HTTPS Sentry ingest origin when configured.

Inline scripts and styles remain allowed for public pages, Clerk UI,
and inline `@page` print rules. Image sources include local photo-preview blobs,
embedded blur placeholders, and Clerk images. Script evaluation is allowed
only in development for Next.js tooling.

The landing, overview and public information pages read the Clerk session on
the server to display a Dashboard link for signed-in visitors. They remain
public and do not fetch a workspace or student data.

## Ownership model

```text
Clerk user
  → TeacherProfile
    → BetaAgreementAcceptance
    → Workspace
      → ClassGroup
      → RosterStudent
      → EvidenceRecord → optional EvidencePhoto
```

- Server entry points derive the current Clerk user; they do not accept a user or workspace ID from the client.
- Every protected read and mutation includes the current `workspaceId`.
- Student/class/evidence relations use composite same-workspace foreign keys where the relation crosses an ownership boundary.
- Cross-workspace writes are rejected by both application checks and PostgreSQL constraints.
- V1 has no global student identity and no cross-teacher sharing.

## Mandatory beta acknowledgement

The beta acknowledgement is a server-enforced authorization condition between
Clerk authentication and teacher-product access:

```text
signed-in Clerk user
  → provisioned TeacherProfile and Workspace
    → current agreement-version acceptance exists
      → teacher-product route or Server Action
```

- `/beta-acknowledgements` is authenticated but sits outside `/app` so a
  teacher without acceptance can complete the gate without a redirect loop.
- Every `/app` read redirects to the acknowledgement flow when the current
  agreement version is absent.
- Teacher-facing Server Actions use the same acceptance-aware workspace
  resolver and fail closed when invoked without current acceptance.
- The acknowledgement page and its one acceptance action are the only
  teacher-facing boundaries allowed to provision a workspace without prior
  acceptance. Public routes and the sanctioned `/operator` exception remain
  outside this teacher beta gate.
- The current agreement, terms, and privacy versions are immutable server-owned
  code constants. Only the agreement version determines whether acceptance is
  current. The terms and privacy versions match the dates on those pages.
- The agreement limits the beta to fictional or synthetic student information.
  Public pages and in-product guidance must state the same rule and must not
  offer school policy or authorization as a way around it.
- Incomplete step progress is transient React state. ClassTrace does not store
  partial acknowledgements in PostgreSQL or browser storage.
- Final submission validates the exact six server-defined acknowledgement IDs.
  Version values and the app release are never accepted from the browser.

## Controlled-beta identity access

The shared Clerk development instance uses Waitlist mode for the controlled
beta. Existing Clerk users retain sign-in access. A new address may express
interest through Clerk, but it cannot create a ClassTrace account until the
operator approves the waitlist entry or sends an invitation. A valid
invitation continues through the public `/sign-up` route and Clerk's hosted
flow; ClassTrace does not add an application-owned allowlist or organization
model. A bare `/sign-up` visit without Clerk's `__clerk_ticket` does not render
Clerk; it explains invitation-only access and links to the overview and sign-in.

Before changing Clerk access mode, inventory the existing users and compare
the configured `CLASSTRACE_OPERATOR_CLERK_USER_IDS` values to real Clerk user
IDs. Issue pilot access from Clerk only after confirming the intended email,
and do not remove an existing user as a substitute for revoking future sign-up.

### Sanctioned operator exception

The private owner-only operator console is the sole sanctioned exception to
the normal current-workspace resolution rule. After independently authorizing
the current Clerk user against the configured operator allowlist, its
server-only domain functions may list a bounded page of Clerk users, filter by
name or email, and select one target account. The exception is limited to safe
account metadata, aggregate class/student/evidence counts, guarded loading of
the canonical fictional demo dataset into one existing acknowledged workspace,
whole-account deletion, and destructive-action auditing. It does not expose
evidence or roster content, allow impersonation, or create a reusable
cross-workspace access layer. Demo loading uses deterministic per-Clerk-user
IDs and rechecks the target workspace and current beta acceptance inside the
same serializable replacement transaction.

Operator audit rows deliberately have no relation to a teacher profile or
workspace, so they survive deletion without retaining student names, roster
data, evidence content, or raw notes. This intentional schema model and its
migration are asserted by the schema-shape test; the broader prohibition on
admin, district, organization, and membership models remains in force.

## Main data models

- `TeacherProfile` maps Clerk identity to app-owned data.
- `BetaAgreementAcceptance` stores immutable teacher acceptance history with
  one row per teacher and agreement version, including the accepted terms,
  privacy version, timestamp, and app release.
- `Workspace` is the personal teacher ownership boundary.
- `ClassGroup` organizes roster setup.
- `RosterStudent` is a teacher-owned student entry with a mention handle and one active class assignment during the limited beta.
- `EvidenceRecord` stores an optional teacher-approved Evidence note plus reviewed structured fields. It never stores the raw capture.
- `EvidenceDraft` stores one unapproved draft and its photo as encrypted data that ClassTrace cannot read, with access expiring seven days from capture and physical cleanup on the next listing. No table holds raw capture text.
- `EvidencePhoto` stores one server-validated WebP for an evidence record through a composite same-workspace relation. Ordinary read models select only whether a photo exists.

See `prisma/schema.prisma` and committed migrations for exact constraints.

## Evidence lifecycle

```text
unfinished capture, in this page's memory only
  → Capture
  → DraftStore on the page, with encrypted IndexedDB copies of unsynced work
    ⇄ sealed on the device with the teacher's draft key
    ⇄ EvidenceDraft row the server cannot read (≤ 7 days)
    ⇄ opened on the teacher's other connected devices
  → deterministic parser/matchers
  → unmatched-student resolution (match existing or create in active class)
  → review UI
  → teacher-approved save input
  → ownership and input validation
  → durable EvidenceRecord
  → feed / timeline / report / student CSV / workspace ZIP
```

“Approve and save” in the composer goes from the parser straight to the save
input, without a sealed draft or the review UI.

### Draft boundary

> Unapproved observations are encrypted on the teacher's device with a key
> ClassTrace never receives. Our servers may hold the encrypted copy for up to
> seven days. Approval is the only action that sends us a readable observation.

Two requirements carry equal weight: the backend can never read an unapproved
observation, and a draft captured on a phone is waiting on the laptop, photo
included, with no step to repeat. A change that trades one for the other is a
product decision, not an implementation choice.

**The key.** The first device that saves a draft makes a random 16-character
draft code (80 bits, in an alphabet without look-alike letters). PBKDF2 with the
workspace ID as salt stretches it into an AES-256-GCM key and a key ID, a
one-way label. The teacher types the code once in each other browser. The code
is never chosen by a person, so it cannot be guessed, and it is never placed in
a URL, a password field, the clipboard or a request. A password manager would
file it beside the ClassTrace sign-in, and could later fill it into that form
and send it to Clerk.

The server stores only the key ID on `Workspace`, so a new browser can tell that
a code already exists and check a typed one without sending it. The server takes
no part in handing over the key, so it cannot add a device of its own. A wrong
or dishonest key ID can stop sync but reveals nothing.

**Losing the key.** Any connected browser can show the code again. If none is
left, nobody can open the waiting drafts, including ClassTrace. The teacher can
start over with a new code, which deletes the unreadable drafts after a
confirmation. Saved evidence is never affected.

When no open draft uses the old code there is nothing to lose, so the teacher
can make a new one without that confirmation. That request never deletes: the
foreign key from drafts to the workspace's key ID refuses the change if a draft
has arrived meanwhile. Either way, other connected browsers then ask for the
new code.

**Capture never waits for a code.** An unconnected browser captures, reviews and
approves its own drafts. They stay on that browser until it is connected, and
then sync.

**Managed devices.** Setup needs no install, extension, camera, pairing or
direct connection between devices, only the ordinary HTTPS requests ClassTrace
already makes. A school that inspects traffic sees encrypted drafts until one
is approved. Some
schools clear site data whenever the browser closes. ClassTrace cannot prevent
that, so such a browser asks for the code after each sign-in. A usable copy of the code must survive elsewhere to reopen saved drafts. If that proves common on the laptops teachers use, it conflicts with
the second requirement above and has to be decided again, not patched.

**The draft.** `DraftContent` in `lib/drafts/draft-content.ts` holds the capture
as typed, its local calendar day, the chosen student, the Evidence note, the
teacher's corrections, the evidence date and a photo ID. It exists only on
devices. Filing that ClassTrace reads from the note is recomputed on each
device, so only teacher decisions are kept. Every draft carries its own single
student.

**Several students in one capture.** `lib/students/share-note.ts` gives each
student a copy of the note on the device, before any draft exists. In each copy
the names are replaced by that student's own, so older releases read it as an
ordinary one-student draft and the draft format did not change. A name typed
without @ is ordinary text and stays. Every draft has its own ID, encryption and
revision, and a photo is sealed again for each student. No draft or request says
that others exist. The server could still guess it from requests that arrive
together, close capture times, or similar sizes. `versionOf` is never used
between students: it shares one evidence record, so only one of them could be
approved.

`lib/drafts/sealed-draft.ts` is the only module that turns a draft or its photo
into something that may leave the device. Text becomes `v1.` and base64url over
a random nonce and the ciphertext, padded so its length says little. A photo
becomes a version byte, a nonce and the ciphertext, with its type and size
inside, padded to a multiple of 64 KB. Each is bound to its workspace, draft and
purpose, so the server cannot swap one for another.

**Across releases.** A draft can outlive the release that saved it, so sealed
drafts and local draft records carry a format number. See
[Draft format compatibility](#draft-format-compatibility).

**What the server knows.** Random draft and photo IDs, the key ID, a revision,
capture and expiry times, how a draft ended, approximate sizes, and whether a
photo exists. It does not know the student.

**Lifetime.** For offline captures the server estimates capture time from the age the device reports. A clock change can affect that estimate. A database constraint fixes expiry at seven days from that timestamp, and
every read and write filters on it, so access stops on time. ClassTrace has no
scheduled jobs: expired rows are physically deleted when any teacher next loads
drafts. That delete is the one draft query without a workspace predicate; it
matches only on expiry and returns nothing. Drafts from one capture are dated
200 ms apart, so every device lists them in the order the teacher named them.

**Ending.** Approval and deletion erase the sealed draft and photo in the same
statement that ends the draft, and approval does so in the transaction that
saves the evidence. The empty row stays until expiry so a device that was
offline cannot bring the draft back. Ended drafts are never reopened.
`DraftStore` tells the approval which version of which capture it is for and
hands over the photo. It refuses while the photo is not on this device, because
approving would erase the sealed copy.

After student deletion the browser attempts to discard loaded drafts about that student alone. Offline work and concurrent changes can survive. The server has no student column for drafts, though request timing can suggest a link. A draft it cannot open stays unreadable to the server, asks for a
student wherever it is opened, and expires.

**Concurrency.** Each row has a `revision`. Save, delete and approve all name the
revision the device last saw, and anything else changes nothing and returns the
current sealed draft. If this device also has different unsaved work, it keeps
both: the saved draft stays as it is and the work here becomes a second draft
that says where it came from. There is no merging. A device chooses a `writeId`
for each save, so it can recognize its own save after a lost response.
An unresolved write keeps the local recovery copy even after undo. An approval
reported by another device cannot confirm unsynced or unsaved changes. Those
changes remain available for review.

**Photos.** Photo bytes are normalized and metadata-stripped locally, sealed,
and uploaded once, after the draft's text, one photo at a time. Text edits
never send the photo again. A workspace can hold 100 draft photos. New drafts and photo uploads lock the workspace row while checking capacity and writing. Until a photo
arrives, other devices say so. iOS stops a page soon after the phone locks and has no background sync, so
an interrupted upload can resume when ClassTrace is opened there. The local
draft reference stays with pending photo bytes. A conflict copy waits for the
original photo before sealing its own copy with fresh IDs. If the server no
longer has that photo, the copy goes on without it and asks for a photo
decision like any other draft that is missing one. A replaced photo stays on the
device until the server confirms the draft that no longer names it, because
another device's version may still win and need it.

**Transport.** `/app/drafts` and `/app/drafts/photo` are route handlers, because
Server Actions from one page run in turn and a slow draft save would hold up
approval. They require a same-origin request and the current accepted workspace.
Requests refuse redirects, so an expired sign-in cannot send a draft on to
another address. The client also sends the workspace its page was opened for. A mismatch is
refused, so a page left open across accounts cannot mix their work; the header
never selects a workspace.

**On the device.** `DraftStore` keeps one state per page and separates four kinds of work:

- An unfinished capture is what the teacher is writing, one for the Feed and one
  for each student. It survives moving around ClassTrace but not a reload, and
  leaving the page or signing out warns first. It is never stored, even
  encrypted: the privacy page says that a note exists only on the page before
  Capture.
- An unsaved edit is what the teacher has changed in review but not saved. It
  is held beside the draft and in IndexedDB, survives navigation, a reload and
  another device ending the draft, and is never sent, even encrypted. Save
  changes turns all of it into the draft at once; Cancel discards it. A draft
  with one cannot be approved.
- A draft is what was captured or explicitly saved. Only this syncs.
- Evidence is what was approved.

**Approved as captured.** `DraftStore.approveCapture` gives the capture a draft
ID and stores an encrypted copy in this browser, then approves it like any other
draft, so a retried save is still one record. Nothing is sealed or sent before
the approval, and it is not listed as a draft while the save is out. If the save
fails, or the page closes before the answer, it becomes an ordinary draft and
syncs. The composer offers this only for one matched student with nothing left
to settle, and builds the filing it shows and the record it sends with the same
code as review.

**Stored before sent.** Every approval first waits until this browser has
answered for the draft's text and photo, so closing the page during the save
leaves a draft to come back to. Storage that refuses, or has not answered after
two seconds, does not stop the approval. Leaving the page warns while work is
only in memory, and a write without an answer counts as that. A removal waits
for an earlier write of the same record, so nothing is stored again after the
save.

A save made after another device changed the draft follows the same rule as any
other conflict and keeps both versions.

The store retries pending writes when
the page is hidden, retries while the server is
unreachable, and refreshes when the page regains focus or connection, or is used
again after 30 seconds. It does not poll. At most four drafts save at once, new
text goes before photos, and drafts that failed least often go first. Requests
that fail together count as one failure, so a group waits no longer to retry
than a single draft. Hiding the page or signing out sends everything at once.
IndexedDB holds the draft code and key, work the server has not confirmed, and
draft photos, encrypted with a separate non-extractable key. That key is in the
same browser profile, so it protects against casual inspection, not against
someone using that profile. If storage is refused, the page says so and asks to
stay open.

**Sign-out.** Sign-out first checks that ClassTrace can be reached, because clearing cannot be undone and signing out offline would fail after it. It then tries to sync, and always confirms browser-wide cleanup, because a page cannot see other tabs' unsaved work. It warns strongly only when work exists nowhere else, when saved drafts need a code made here that the teacher has never viewed, or when it could not check; otherwise it asks calmly. It checks again on confirmation, and asks again if there is now more to lose. It clears IndexedDB, its keys and the report handoff, and broadcasts a
content-free signal so other open tabs clear too. An expired sign-in clears
nothing, and another account on the same browser never uses this key.

**What keeps it true.** Each of these fails a check when broken:

- The server has nothing to read with. A schema test lists every `EvidenceDraft`
  column, and database constraints accept only the sealed form.
- Server code cannot import the readable draft or the key. Those modules are
  marked `client-only`, which fails the build.
- Transport functions accept only values made by `sealed-draft.ts`, and lint
  refuses any other network call from browser code.
- The promise test captures, edits, fails, reviews and signs out with a unique
  phrase in the note, corrections and photo, then looks for that phrase and the
  code in every request. It runs against the real client code in `npm test`.
  `e2e/cross-device-drafts.spec.ts` repeats the search over every request to any
  host from two real browsers. `npm run test:e2e:drafts` runs it on a database
  and server made for that run; CI cannot, because it has no sign-in.
- CI runs the database tests, which prove the constraints and workspace
  isolation against PostgreSQL.

**Limits.** ClassTrace also publishes the web app that does the encrypting, so a
malicious or compromised release could break the promise. The checks above guard
against mistakes, not against that. The promise does not cover someone using the
teacher's unlocked device, software a school installs on it, or a student name
the teacher adds to the roster during review. Say so wherever the promise is
published.

### Draft format compatibility

A draft lives for seven days, a teacher can have several devices, and a page can
stay open through many deployments. So a draft may be read by a later release
than the one that saved it, or by an earlier one. `DRAFT_FORMAT` in
`lib/drafts/draft-content.ts` is the number of the format a release writes, and
the newest it can read.

- A release reads every earlier format. A draft without a number has format 1.
- A release leaves a newer format alone. It does not open, change or approve such
  a draft, because saving it back would drop what it does not know. The Feed says
  that the page cannot open it, and other drafts keep syncing.

**This check starts with commit `dd94ac6`.** Releases before it ignore the number:
they open a newer draft, drop its new parts and save it back without a warning.
None of them reached Production. The first Production release with encrypted
drafts must contain that commit. Once any format above 1 has been saved, no build
of an earlier commit may be used on that database, including the old Preview
deployments that still run against `classtrace_dev`.

#### Which changes need a new number

| Change | New number? |
|---|---|
| Add, remove or rename a field of `DraftContent`, or a filing key | Yes |
| Give an existing field another meaning | Yes |
| Accept a value that earlier releases refuse | Yes |
| Accept fewer values than before | Not by itself, but still accept what earlier formats allowed |
| Change the draft record a browser keeps (`UnsyncedDraft`) | Yes |
| Change how a note is parsed or matched | No, filing is worked out again on each device |
| Change the stored draft code or photo records | They have no number, see below |
| Change the encryption, the `v1.` form, the photo version byte or the key | Not covered, see below |

**Meaning.** A new meaning is the easiest change to miss: the fields stay the
same, so no test fails, and an older page shows the draft normally and saves it
back with the old meaning. It includes what an empty, missing or null value says
(an empty correction means “removed”), the unit or time zone of a date, the way
tags are written in text, and which note a `reading` came from. Ask of every
changed field what a page from the release before would do with it.

**Local draft records.** They share the number with sealed drafts, so a change to
the record alone also keeps older pages from opening newly synced drafts. The
number is stored once, beside `content`, `base` and `edit`, and not inside them.
A release that converts an earlier format must hand that number to
`parseDraftContent` for all three. Without it they are taken for format 1. An
unsaved edit that cannot be read is dropped and its draft kept, so a missed
number here loses a teacher's edit without a word.

**Draft code and photo records.** An older page can read them, and can write them
back without what it does not know. Add only an optional field whose absence is
safe. Anything else needs a new browser storage version, with the cost below.

**Encryption.** The server and a database constraint accept only the `v1.` form
and photo version 1, so changing either is a migration and a separate decision.
A draft code must lead to the same key for good.

#### Raising the number

1. Raise `DRAFT_FORMAT` in the same change, and convert each earlier format by its
   number. Do not guess the format from the values.
2. Add a fixture sealed by the new release beside `draft-format-1.fixture.json`,
   and keep every earlier fixture and its test. Never regenerate one.
3. Update the field list in `draft-content.test.ts`. If only a meaning changed,
   that list stays the same, so add a test that an earlier draft is converted.
4. Run `draft-sync.simulation.test.ts` with more schedules and
   `npm run test:e2e:drafts`.

#### Rolling back

Rolling back to a release that reads only the earlier format loses nothing at
once, but it hides work:

- Drafts in the newer format cannot be reviewed, changed or approved. The Feed
  suggests a reload, which does not help. They still expire seven days after
  capture, so roll forward before the oldest one does.
- Unsynced work in the newer format waits in its browser under the same limit.
  Signing out there deletes it.
- Drafts captured meanwhile have the earlier format and open normally later.
- Saved evidence has no draft format and is not affected.

If a change must be safe to roll back, release it in two steps: first a release
that reads the new format and still writes the earlier one, then one that writes
it. Rolling the second back to the first hides nothing. One constant does both
jobs today, so the first step has to separate them.

**The browser storage version cannot be rolled back.** A browser refuses to open
storage with an earlier version than the one it has. After a rollback, a page asks
for the draft code again, cannot reach unsynced work and cannot keep any new
work. The same happens at once to an older tab that is still open when another
tab upgrades the storage. Nothing is deleted, and a later release finds it again,
within the seven days. Raise this version only when nothing else works, in a
release that changes nothing else.

### Permanent evidence boundary

The client submits only the reviewed Evidence note, structured fields, optional normalized photo, and the draft's random ID when the teacher validates. Parser follow-up suggestions are review hints; they are never submitted or saved. The server:

1. Resolves the authenticated workspace.
2. Enforces input length/count limits.
3. Interprets the reviewed date with a bounded browser timezone offset and rejects dates before the workspace's local creation day or after the teacher's current local day.
4. Rechecks that the student is active and owned by the workspace.
5. Rechecks the optional class relation in the same workspace.
6. Independently validates and re-encodes any photo without image analysis.
7. Writes the evidence record and optional photo inside the shared serializable transaction protocol.

#### Retried saves

A save response can be lost after the record is committed. `EvidenceRecord.sourceDraftId`
holds the original capture ID and is unique within the workspace. Split versions
share this ID. Approval also identifies the exact version to close, so the
other version stays available for comparison. Only an explicit decision to
keep leftover work as a new observation gives it a new capture ID.

- An identical retry returns the original record. The summary and class are
  ignored in that comparison because they are derived.
- A retry whose reviewed content or photo changed is refused with an
  explanation. The saved record is never overwritten.
- After any failed write the server checks for the draft's record before
  reporting failure. The client describes a missing response as unconfirmed.

Evidence saved before this column has a null draft ID. The ID is not shown,
logged, or exported.

An unmatched mention may remain only in the draft. During review,
the teacher may match it to an active roster student or create a roster student
through the existing workspace-scoped student mutation. Student creation alone
does not approve or save the evidence; the later evidence save still rechecks
the resolved active student and class ownership.

Photo-only and legacy structured records may have a null Evidence note. Photo-only records do not receive fabricated summaries or structured fields; legacy structured records remain labeled honestly.

Saved evidence has no archived state. A record is shown wherever its student is active, hidden with its student while that student is archived, and removed only by permanent deletion or a student/account delete cascade. The migration that removed the retired evidence-archive column aborts instead of deleting or resurfacing any evidence still marked archived; an operator must restore or permanently delete those records first.

## Server and client responsibilities

### Server Components

- Resolve workspace identity.
- Load roster, evidence, timeline, report, and settings read models.
- Redirect for auth/readiness and choose route-level empty/not-found states.
- Pass only client-safe fields into Client Components.

### Client Components

- Own review, filter, confirmation, and pending state.
- Reach drafts and unfinished captures only through the page's `DraftStore`, and `sessionStorage` only through the student report handoff helper.
- Call Server Actions with domain input, never ownership identity.
- Optimistically hide rows only after a successful action result and then refresh the server view.

### Server Actions

- Authenticate first.
- Require the current beta agreement for every teacher-product mutation; the
  acceptance action itself uses the narrow pre-acceptance provisioning path.
- Call a domain function that validates/scopes the operation.
- Return a typed success/error union with safe teacher-facing copy.
- Revalidate affected routes after success.
- Log contextual operation failures without logging raw notes or sensitive input.

## Outbound support feedback boundary

```text
authenticated Settings form
  -> validated provider-neutral feedback payload
    -> server-only Resend adapter
      -> Resend email/log systems
        -> configured ClassTrace operator mailbox
```

The form sends only the teacher-selected category, teacher-entered description
and reply email, pathname, bounded browser/device string, release, server
timestamp, authenticated Clerk/workspace IDs, and an optional validated error
reference supplied by the site-wide error fallback. It does not query or attach
roster, class, evidence, capture, cookie, IP, query-string, screenshot, raw
error detail, or file data.

ClassTrace does not persist feedback or the Resend email ID in PostgreSQL,
browser storage, analytics, or application logs. Resend and the operator mailbox
process and may retain the submitted email under their own operational settings.
The UI warns teachers not to include student information, but that guidance is
not a claim that free-text feedback is de-identified. Provider failures return
safe teacher-facing copy and logs contain only a fixed operation prefix and safe
failure classification.

Public support and account-deletion pages direct signed-in teachers to this
same form. Account and deletion requests use the **Account or data request**
category so the authenticated Clerk/workspace identifiers travel through the
existing bounded support path. The public pages do not expose the configured
operator mailbox or add a second unauthenticated message endpoint.

### Controlled-beta support procedure

1. Ask signed-in teachers to use **Account > Help and feedback** and to omit
   student information. For sign-in trouble, use the invitation reply path so
   the operator can confirm the intended email.
2. Correlate the message using its release, route, error reference when
   present, and authenticated Clerk/workspace identifiers. Use the `/operator`
   directory only when account metadata is needed; do not inspect evidence
   content or production database rows.
3. Reply through the operator mailbox, record no support content in
   ClassTrace, and request a fresh safe report if the original message lacks
   enough detail.
4. Treat delivery failure as unresolved: keep the teacher's form values,
   retry after provider/configuration checks, and never copy the report into
   logs as a workaround.

### Two-stage full-account deletion

1. The signed-in teacher sends **Account or data request** with the requested
   scope and reply email, exports any records they are authorized to retain,
   and signs out before deletion begins.
2. The operator confirms the target by exact email in `/operator`. If the
   request and Clerk identity do not correlate, stop and resolve the mismatch.
3. Run **Delete ClassTrace data** first. Confirm the teacher profile, beta
   acceptance history, and workspace are absent and retain only the narrow
   deletion audit. Do not sign in as the target between stages because app
   entry can recreate app-owned profile data.
4. Only after ClassTrace data is absent, run **Delete Clerk user** as the
   separate second confirmation. If this step fails, leave the workspace
   deleted and retry only the Clerk stage; never bypass the operator flow with
   a direct database edit.
5. Confirm both audit outcomes and reply to the requester. A successful
   workspace deletion is not a completed account deletion while the Clerk user
   still exists.

## Concurrency and relational integrity

Active class/student checks that protect a dependent write run inside `withSerializableTransactionRetry`. Serialization conflicts are attempted at most three times, whether Prisma reports them as `P2034` during a query or the database adapter raises `TransactionWriteConflict` at commit; other failures are rethrown.

This protocol is used for class archive, student create/update/archive/restore, roster import, and evidence save where a preflight check alone could race with another mutation.

Database migrations:

- Refuse to conceal existing cross-workspace drift.
- Enforce composite workspace relations.
- Preserve student-delete evidence cascade.
- Null only `classGroupId` when an optional class is deleted.
- Avoid redundant workspace indexes already covered by leading composite keys.

## Input boundaries

`lib/validation/input-limits.ts` is the central limit contract. Domain boundaries reject oversized IDs, names, notes, fields, arrays, import text, lines, and row counts before database access.

These limits protect resource usage and database hygiene; they are not substitutes for ownership or content review.

## Feed and reporting

- The global evidence feed applies its bounded free-text query inside the
  authenticated workspace predicate, counts the same predicate, and reads at
  most 20 records per page.
- Applied Feed search and page state stay in transient client state and never
  enter the URL. A workspace-scoped Server Action queries the feed. A browser
  refresh or navigation away and back resets the feed to unfiltered page 1.
  Search and pagination exclude evidence for archived students before count,
  skip, and take.
- Explore Evidence uses a versioned (v2) direct filter with only result view,
  student IDs, normalized tag any/all/exclude values, saved evidence-type
  labels, case-insensitive exact topics, one local-calendar date rule, class
  IDs, and a photo-presence rule. Unsaved filter edits remain client
  state, are not encoded in the URL, and reach the server only through an
  explicit **Show results** or **Update results** action. View changes and
  pagination query the last applied filters without committing unfinished edits.
- Explore derives evidence rows, alphabetized student groups, complete counts,
  and expanded supporting evidence from the same authenticated
  workspace-scoped predicate. Evidence pages contain 25 rows, student pages 20
  groups, and supporting-evidence pages 10 rows, each with one lookahead row.
  The printable Explore report reuses that predicate, returns at most 300
  records oldest first with the complete count, and is requested only by the
  explicit Print report action; its question never enters the URL.
- Explore excludes evidence for archived students. Its class filter means the
  class relation stored at validation; referenced archived classes remain
  selectable while evidence for active students uses them, and a
  deleted class relation does not exclude otherwise matching evidence.
- Query definitions, selected IDs, tags, evidence content, and photo bytes are
  not logged or sent to telemetry. Query evaluation checks only the owned photo
  relation and reuses authenticated photo delivery for results.
- Timeline and report filters stay in transient client state and out of the URL.
  When the initial timeline contains the entire history, structured filters
  work on those records in memory. Text search, paginated histories and reports
  use workspace-scoped Server Actions. Timeline requests recheck the active
  student and fetch only the matching page and count. Refresh reloads the
  summary, filter options and unfiltered records.
- **Print these results** hands the applied filters to the dedicated report route
  through one `sessionStorage` entry scoped by workspace and student. The entry
  expires after five minutes, is consumed and deleted when the report mounts,
  and is cleared on sign-out across tabs. It serves only this navigation.
- Report grouping and entry selection are client-only page state; they are
  never persisted, and the report summary counts only the included entries.
- Report date boundaries include the browser’s offset for each boundary so daylight-saving changes and non-UTC teachers are interpreted correctly.
- CSV export uses only validated records for the requested owned student and
  labels each row with the class relation stored when that evidence was saved.

### Workspace export

Settings posts to `/app/settings/export` without an identifier. The route
requires a same-origin request and resolves the current accepted workspace.
`lib/export/workspace-export.ts` rechecks the teacher/workspace pair and
current acceptance in a repeatable-read snapshot. It selects workspace and
teacher display metadata, every class and roster entry (including archived
ones), all saved evidence and photo metadata. Clerk identifiers, account
agreement history, operator audit rows, unapproved drafts and saved draft IDs
are outside the workspace export.

`workspaceFiles` emits one workspace's relative files independently of HTTP
and ZIP packaging. Version 1 includes a README, a manifest with counts, the
lossless `workspace.json` with relational IDs and UTC timestamps, spreadsheet
views of classes, students and evidence, and numbered WebP files. Each photo
path is relative to that workspace's folder. The evidence class is the one
stored at validation. CSV formula protection leaves the JSON unchanged.

The uncached attachment streams directly to the browser. Metadata is held in
memory for one workspace. Immutable photo bytes are fetched by scoped ID in
small batches after the transaction closes. A missing or mismatched photo
aborts the stream before the ZIP directory is written. The server retains no
archive. The downloaded ZIP is unencrypted.

## Failure handling

- Auth failures redirect through Clerk-protected routes.
- Expected validation/ownership failures return typed errors without revealing whether another workspace owns an ID.
- Route-level `loading.tsx`, `error.tsx`, and `not-found.tsx` provide safe recovery states. A root `global-error.tsx` covers failures outside the authenticated app boundary and failures in the root layout.
- Unexpected boundary failures display an opaque `CT-S-` server-digest reference or `CT-C-` client reference, offer Next.js retry, and link to the existing Help and Feedback form without attaching raw error details.
- Next.js request instrumentation logs server references with only the route template and framework failure classification. A narrow registration action logs the same displayed client reference when the server remains reachable; neither log path includes error messages, stacks, concrete URLs, request data, or teacher/student content.
- Sentry receives scrubbed exception types and stack frames, safe opaque error references, known parameterized ClassTrace route templates, allowlisted capture mechanisms, runtime/release metadata, sampled timing, and static operation labels for unexpected action/domain failures that the application catches and maps to safe UI results. Recognized Prisma, PostgreSQL, JavaScript, and React production-invariant failures receive a fixed plain-language title plus allowlisted source, type, code, operation-stage, failure-kind, and ClassTrace schema-object tags. React hydration invariant `418` also retains only its `text` or `html` mismatch subtype. Parsed React component-stack frames may retain identifier-shaped component symbols and safe source locations, but never the raw component-stack string. Browser and OS names plus major versions and the desktop/mobile/tablet device class are normalized from fixed allowlists. A safe title may say `Database setup is missing a required table: BetaAgreementAcceptance (Prisma P2021) while resolving the current workspace for evidence.save`; it never contains IDs or teacher-entered content. SDK collection and final send hooks remove user identity, IP-derived data, cookies, headers, bodies, query parameters, hashes, concrete request URLs, breadcrumbs, local variables, database values, arbitrary context, unrecognized provider metadata, user-controlled error messages, component props/rendered text, attachments/screenshots, and device models. Session Replay and Sentry log shipping are disabled. Sentry ingestion can still infer an IP address from the connection, so the Sentry project must keep "Prevent Storing of IP Addresses" enabled.
- Destructive actions require explicit confirmation and do not disappear from the UI until the server succeeds.
- Unexpected action/domain errors are sent to Sentry with an allowlisted operation label and bounded safe diagnostic classification. Local logs may contain the same source, type, code, failure kind, and allowlisted ClassTrace schema object; raw exceptions and raw notes are never logged.

## Test layers

1. Pure domain tests for parsing, matching, normalization, limits, and read-model conversion.
2. Mocked domain/action tests for auth, ownership predicates, failures, and revalidation.
3. Rendered interaction tests for review, form submission, route behavior, filtering, copy, and long content.
4. PostgreSQL integration tests, run in CI and opt-in locally, for migration replay, composite constraints, cascades/nulling, and concurrency invariants.
5. Production build for framework/type integration.

`npm run test:coverage` reports the whole selected application surface. Current global floors are intentionally conservative because untested presentational lines should not hide strong domain coverage; raise them only with real behavior tests.

## Deployment contract

### Environment matrix

| Runtime | Database boundary | Identity and support variables | Test-only variables |
|---|---|---|---|
| Local (`.env.local`) | `DATABASE_URL` targets `classtrace_dev` in `classtrace-nonproduction` | Clerk development keys and route variables; operator user IDs; development Resend sender/recipient; Sentry DSNs | `TEST_DATABASE_URL` targets only `classtrace_test`; `TEST_DATABASE_RESET_ALLOWED=0` except for the explicit test process |
| Vercel Development | `DATABASE_URL` targets `classtrace_dev` | Applicable Clerk, operator, route, Resend, and Sentry variables | Never set |
| Vercel Preview | `DATABASE_URL` targets `classtrace_dev` | Applicable Clerk, operator, route, Resend, and Sentry variables | Never set |
| Vercel Production | `DATABASE_URL` targets the `classtrace` project, `production` branch, `neondb` database | Applicable Clerk, operator, route, Resend, and Sentry variables; build-only `SENTRY_AUTH_TOKEN` | Never set |

The explicit `demo:reset:local` operator command may replace the contents of
one confirmed Clerk development workspace with the canonical fictional demo
dataset. It uses only `.env.local` `DATABASE_URL`, requires a Clerk `sk_test_`
key and an explicit command confirmation, verifies the live Neon identity inside
the reset transaction, permits only `classtrace_dev`, and refuses the canonical
production project, branch, and database. The separate production demo reset
keeps its dedicated URL, account, and exact production identity contract. The
in-app `/operator` demo action verifies that same exact production identity at
the start of its transaction, before resolving or modifying the selected target;
non-production demo loading remains a command-line-only workflow.

Production data is never copied or branched into non-production. Verify a
database target by project, branch, and database name without printing the
credential. Vercel environment-variable changes apply only to new deployments,
so redeploy after changing configuration.

### Production migration and release procedure

For the first release replacing tab-only drafts, arrange a pause in capture
with the beta teachers. Have them finish reviewing or explicitly discard
remaining drafts in every open tab before upgrading. The old drafts expire at
local midnight. If outstanding work is uncertain, keep the previous version
available through that window. The new browser storage format clears the
earlier session notes and photo store on first use. A database backup cannot
restore them. The upgrade does not silently enroll earlier captures in sync.
That release must contain commit `dd94ac6`, which starts the
[draft format check](#draft-format-compatibility).

1. Identify the exact release commit, review its migrations, and pass
   `npm run lint`, `npm run test`, and `npm run build` locally.
2. Reconfirm that the migration process receives the Vercel Production
   `DATABASE_URL`, not the local or Preview value. Keep destructive test
   variables out of the process.
3. Run `npm run db:migrate:deploy` once against Production before promoting the
   new application version. Do not use `npm run db:migrate` in Production.
4. If migration succeeds, deploy the same checked release, then smoke-test the
   public page, `/sign-in` through the real form, the invited `/sign-up` flow,
   one authenticated read path, and one evidence save with a photo before
   inviting teachers. The browser console must show no Content Security Policy
   violations, and signed-in pages must return the `no-store` header.

If a migration fails, stop the release. Do not deploy the new app, repeatedly
rerun the migration, edit an already-committed migration, or mark it resolved
without proving the database's actual state. Preserve the sanitized migration
error, inspect the failed migration and database state, and choose a reviewed
forward repair or restore. Resume only after `prisma migrate status` and the
database agree on the applied state and the normal gates pass again.

For the initial one-person controlled beta, the owner accepts the current
six-hour Neon history window. Revisit the recovery window before expanding the
beta or describing the service as production-ready.

### Vercel rollback and redeploy procedure

1. From the Vercel project, identify the current deployment and the immediately
   previous healthy Production deployment. Record the URLs before changing
   routing. If the current one raised `DRAFT_FORMAT` or the browser storage
   version, read [Rolling back](#rolling-back) first: the older build cannot
   open newer drafts, and they keep expiring.
2. Use **Instant Rollback** (or `vercel rollback`) to restore the known-good
   deployment, then verify `/`, `/sign-in`, and an authenticated app read.
   A rollback points traffic to the older build and its older environment
   snapshot; it does not reverse a database migration.
3. Fix and pass the local gates, create and verify a Preview deployment, then
   produce a fresh Production deployment. Use **Undo Rollback**/promotion (or
   `vercel promote`) to make it current and re-enable normal production-domain
   assignment after a rollback.
4. When configuration changed without a code change, redeploy the intended
   healthy deployment so it rebuilds with the current environment values;
   verify the same public and authenticated paths afterward.

Hosting, monitoring, backups, recovery objectives, support, retention policy, and legal/compliance review are operational decisions outside the code foundation and must be completed before calling the service production-ready.
