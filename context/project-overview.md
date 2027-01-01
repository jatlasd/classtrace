# Product overview

## Purpose

ClassTrace helps an individual teacher capture student-specific classroom evidence before it is lost, review a deterministic interpretation, and later retrieve trustworthy records for one student.

The core loop is:

```text
class-first roster setup
  → quick student-specific capture
  → deterministic structured draft
  → teacher approval or correction
  → permanent evidence
  → feed, Explore, timeline, report, or export
```

The strongest early users are special education teachers, case managers, interventionists, resource teachers, co-teachers, and teachers with substantial documentation needs.

## Product principles

1. Capture is the primary action.
2. Teacher judgment is the authority; parser output is never final by itself.
3. Evidence always belongs to one teacher-owned roster student.
4. Stored and inferred data must be described honestly.
5. Teachers organize evidence as they capture it. They can name their own tags
   in a note, review them and reuse them across lessons or students without
   configuring categories in advance.
6. The product should feel like a calm evidence inbox, not an enterprise dashboard.

## Current behavior

- A signed-in teacher receives one personal workspace.
- Before entering the teacher product, every teacher must agree to the six
  current beta statements, shown together on one page. Acceptance is stored by explicit agreement,
  terms, and privacy versions and is required again only when the agreement
  version changes.
- The controlled beta uses Clerk Waitlist mode. Existing users can sign in,
  while a new teacher must be approved or invited before creating an account.
- Until there is a student to write about, `/app/feed` offers a practice class of
  made-up students or the teacher's own class and names in one step. It then
  suggests three notes to try until the first one is saved.
- Classes organize roster setup and student management. One box adds one name or
  a whole list.
- Students shows who has no note from the last two weeks and can list the longest
  gaps first.
- Every active student belongs to one active class.
- Capture remains global rather than class-scoped.
- A capture may give up to ten students the same note. Their names must be side
  by side, and each student gets a separate draft without the others' @ names. A
  photo goes to all of them, once the teacher says so. Different observations
  are captured separately.
- A draft may name one active roster student or one unmatched mention handle.
- During review, an unmatched mention must be matched to an active roster
  student or resolved by creating a student in an active class.
- Permanent evidence must resolve to exactly one active roster student.
- Deterministic rules suggest evidence type, topic, performance, behavior, tags, and summary. Follow-up suggestions appear only as review hints; a saved follow-up is always written by the teacher.
- Captured drafts collect in one review queue shared by the teacher's connected devices. Capture syncs immediately. Review changes stay on that device until the teacher saves them together. Unsaved changes survive closing review, switching drafts and a reload; only Cancel, deleting the draft or signing out discards them. A draft expires seven days after capture, and editing does not extend it.
- Drafts and their photos are encrypted on the device before they sync, with a draft code ClassTrace never receives. The first device makes the code; the teacher types it once in each other browser. Until then that browser still captures, reviews and approves its own drafts.
- Until a photo has arrived from another device, a draft can be approved only without it or with a new one.
- Each draft shows the student, exact Evidence note, optional photo, date, and deterministic filing, with the words from the note that led to each value. The teacher can correct any one value in place or approve the record as shown. Editing the note does not refile it unless the teacher chooses the new reading. A draft that still needs a student, photo decision, note, type, or valid date names that step instead of offering approval. Evidence dates are limited to the teacher-local calendar window from workspace creation through today.
- When no draft is needed, the teacher can approve a note or photo about one matched student straight from the composer. It shows how the record will be filed, and the wording too if that differs from what was typed. If the save fails, the capture becomes an ordinary draft that says why. A capture for several students always becomes drafts.
- Saving creates a permanent evidence record containing a reviewed note, one validated photo, or both; raw capture text and original photo data are not part of that record.
- Approving the same draft again after a lost response never creates a second record.
- Every successful save produces transient confirmation that the observation was saved to the student's trace, with a direct link to open that trace. The first workspace save may use stronger copy without creating a separate onboarding state.
- Capture shows the 15 latest saved records beside the composer. Explore, a
  student's page and a student's report find older ones with the same
  deterministic search: every word typed must appear in the record, and filters
  cover tags, evidence type, topic, teacher-local dates, follow-ups and photos.
  Explore adds student and class at capture. Filters apply as they are chosen.
- Explore returns paged evidence records or paged student groups with inspectable
  supporting records.
- What was found in Explore or for one student can be printed as a report of up to
  300 entries. The teacher can group it by date, type or topic, or by student in
  Explore, and leave out single entries. It states its filters and has a
  deterministic count summary and follow-up list.
- A student's whole record can be exported as CSV from their report.
- Saved evidence can be permanently deleted from Capture's latest records or the
  student's page. Students and classes
  support archive paths, with restoration available from their archived views.
- Settings includes a Help and Feedback form that sends a bounded support report
  through Resend to the configured ClassTrace operator without storing it in the
  ClassTrace database.
- Public privacy, beta-terms, support, and account-deletion pages describe the
  current beta boundaries and route signed-in requests through Help and Feedback.

## Evidence states

1. Unfinished capture — held only in the open page's memory.
2. Captured draft — readable only on the teacher's devices. The server holds an encrypted copy in a workspace-scoped `EvidenceDraft` row until seven days after capture.
3. Structured draft — deterministic interpretation recomputed from the draft, with the teacher's corrections on top.
4. Teacher-approved evidence — durable database record.
5. Read models — feed, Explore, timeline, report, and export derived from durable evidence.

These states must not be collapsed. In particular, a captured raw note must not quietly become permanent evidence. Approving from the composer skips the draft, not the approval: the teacher presses “Approve and save” with the student and filing in view.

## Current routes

| Route | Purpose |
|---|---|
| `/` | Public explanation and invitation-only beta entry |
| `/privacy` | Plain-language privacy boundaries |
| `/terms` | Controlled-beta terms |
| `/support` | Support path and safe-report guidance |
| `/data-deletion` | Full-account deletion request steps and scope |
| `/sign-in`, `/sign-up` | Existing-user sign-in and invited-user sign-up |
| `/beta-acknowledgements` | Required versioned beta acknowledgement before teacher-product access |
| `/app` | Redirect based on roster readiness |
| `/app/feed` | First class setup, then capture, drafts and latest evidence |
| `/app/explore` | Search and filters across active saved evidence |
| `/app/roster` | Students by class, class management and the archive |
| `/app/students/[studentId]` | One student's saved evidence |
| `/app/students/[studentId]/report` | Printable report and CSV export |
| `/app/settings` | Draft code, data export, Help and feedback, and sign out |
| `/operator` | Direct-URL-only owner account directory, guarded demo seeding, and account administration |

## Explicit non-goals

ClassTrace is not:

- A general teacher notebook or classwide note tool
- A gradebook, SIS, LMS, or district data warehouse
- An IEP-writing or official-document generator
- A parent communication tool
- An admin, organization, or staff-surveillance product
- A general file, media, audio, video, PDF, or attachment repository
- A generative-AI product
- An analytics, billing, or workflow-automation platform

Do not add these by implication through navigation, data models, placeholder controls, dependencies, or marketing copy.

## Vocabulary

Prefer: Capture, Saved evidence, What happened?, Drafts to review, Evidence note, Student, Class, Tags, Follow-up, Timeline, Report, Approve and save.

Avoid inflated terms such as intelligence, insights, automation, compliance, case-management platform, data lake, or AI-powered documentation.

## Readiness posture

ClassTrace is operating as an invitation-only limited beta for a small teacher cohort. The beta agreement permits only fictional or synthetic student information, and all public and in-product guidance must say the same. That beta posture does not represent the service as production-ready, compliant, district-approved, or suitable as a system of record. Expansion beyond the limited cohort still requires deployment validation, monitoring, backup/restore decisions, policy and legal review, and evidence from real teacher use.
