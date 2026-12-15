# UI context

## Authority and experience goal

The current implementation is the visual source of truth. For UI work, read
`DESIGN.md`, inspect `app/globals.css`, and inspect the relevant route and shared
components. When older prose disagrees with the implementation, preserve the
implementation and correct the prose.

ClassTrace should feel like a warm, calm evidence trace for a working teacher.
The interface makes capture, review, and retrieval quick and trustworthy; it is
not a decorative classroom theme or an enterprise dashboard.

Priority order:

1. Quick sentence capture
2. Clear teacher review
3. Scannable saved evidence and direct retrieval
4. Student timeline and reporting
5. Roster and settings support

## Visual language

- Bricolage Grotesque is the application typeface. Display, body,
  label, and compact technical roles use its optical-size and width variations.
- The page ground is warm ivory. White Plates contain active or bounded work;
  pale violet Wells hold inset controls and secondary structure.
- Aubergine ink has three hierarchy levels for primary, supporting, and faint
  content. Rules derive from the same ink.
- Amber distinguishes the live moment, provisional drafts, changed filters, and
  actions that advance work. Ink distinguishes saved, validated evidence.
  Explicit copy and shape must accompany the color distinction.
- Danger pink-red is reserved for invalid and destructive state.
- The trace motif is a fine line with nodes: amber for live/provisional moments,
  ink for saved evidence. The Feed uses ruled day groups and student initials.
- Plates use a 16px radius and subtle shadow; Wells and ordinary controls use an
  8px radius. Full rounding is established for calls to action, navigation,
  filters, search, compact state, and circular identity marks.
- Semantic left rules are allowed for provisional, follow-up, unresolved, and
  danger states. Do not use them as decoration.
- Use semantic tokens and shared utilities from `app/globals.css`; do not build
  a second palette or surface system in components.

The shared brand lockup is an abstract two-circle trace mark beside the
ClassTrace wordmark. The large circle is ink (or Base when inverse) and the
small lower-right node is amber. There is no `CT` tile.

## App shell and hierarchy

- Authenticated teacher-workspace routes under `/app` use a sticky top header on
  every viewport and one `main#main-content`. There is no desktop sidebar or
  fixed route-header rail. Sign-in, beta acknowledgement, and operator routes
  use their own focused layouts.
- At `lg`, Capture, Explore, Students, and Settings follow the brand as
  text-led top navigation; the active destination sits on a Well pill, and a
  compact active-student quick-jump sits beside Sign out.
- Below `lg`, the mobile top header keeps the brand, current route label where
  needed, and a menu. The menu owns the same four primary destinations, the
  student quick-jump, trust/support links, and Sign out.
- The mobile menu traps focus, closes with Escape/backdrop, restores trigger
  focus, prevents background scrolling, and accounts for device safe areas.
- Capture remains the first destination and the visual center of the product.
  Student timelines and reports activate Students without joining global nav.
- Do not add fake search, notification, analytics, review, reporting, or admin
  navigation.

## Core composition

- Capture supports writing a sentence or attaching one photo before choosing a
  student. A roster picker and typed `@student` mentions use the same resolution
  rules. The teacher can add `#tags` while writing.
- Keep pending work visible beside saved evidence on desktop and above it on
  phones. Bound the draft list so a long queue does not bury retrieval.
- Each draft opens directly to review. Prioritize student matching when needed,
  then the exact Evidence note, date and proposed filing. Preserve in-memory
  changes when switching drafts. Require a separate approval for every record.
- Teacher validation is the transition from amber/provisional to ink/saved.
  Never make a deterministic interpretation look permanently saved.
- Successful approval produces a separate transient toast stating that the
  record was saved to the student's trace and linking directly to that trace.
- Saved evidence appears in an open chronological trace rather than repeated
  cards. Evidence text leads; identity, date, class, structured details, photo,
  follow-up, and actions support scanning.
- Explore opens on saved records with a category bar and counted Evidence and
  By student views. Edit one category at a time, preview the combined search,
  and explicitly apply or undo changes. Applied filters stay with the results.
- Students uses linked student Plates in a responsive grid for the overview,
  divided Plate rows for class management, and inline disclosures for adding or
  managing roster records.
- A student timeline keeps the student's identity and all-time summary primary,
  then offers low-emphasis search and optional type, topic, tag, and date
  filters above the month-grouped saved trace. Reports use print-safe ruled
  rows. The header Print report covers full history; a filtered timeline adds
  Print these results, which opens the report with the same applied filters
  through a single-use handoff.

These patterns are contextual. Do not impose a blanket “all cards” or “all
ledgers” rule: active/provisional work belongs in Plates, secondary controls in
Wells, chronological saved evidence in traces, identity entry points in small
linked Plates, and dense management data in divided rows.

## Forms and state

- Every field has a visible label; placeholders are hints only.
- Invalid controls use `aria-invalid` when the error belongs to that control.
- Dynamic error summaries use a live region and receive focus when the teacher
  must act on them.
- Pending buttons use a real ellipsis (`…`) and name the pending action.
- Feed search, Explore queries, and student timeline and report filters use
  transient client state. Search and filter edits apply through explicit
  submission. View changes and pagination use the last applied query.
- Destructive actions state permanence, require confirmation, and restore a
  predictable focus position on cancel.
- Empty states explain the next useful action without marketing language.

## Accessibility and responsive behavior

- Meet WCAG AA contrast for text and interactive states and preserve visible
  keyboard focus.
- Icon-only buttons have accessible names; decorative icons are hidden.
- Navigation landmarks are named and active links use `aria-current="page"`.
- Touch targets approach 44×44px on mobile.
- Color is never the only signal for provisional/saved, validation, error,
  selection, archive, or destructive state.
- Long teacher-entered text, student names, handles, tags, and identifiers wrap
  without horizontal overflow.
- Mobile layouts stack and controls wrap without permanent bottom-navigation
  padding. Roster actions never depend on hover.
- Printable reports remove app chrome and avoid splitting an evidence entry.
- All animation and transition behavior respects `prefers-reduced-motion`.

## Voice

Use direct teacher language: Capture, Explore, Show results, Update results,
What happened?, Review before saving, Evidence note, Student, Class, Tags,
Follow-up, Trace, Timeline, Report, Validate, Archive, Delete.

Do not use AI, insights, intelligence, compliance, district-approved,
case-management platform, automation, or generated-document language.

## Anti-slop rules

- No enterprise dashboard chrome, fake metrics, ornamental school imagery, or
  controls for features that do not exist.
- No gradient text, glass panels, downloaded textures, noise filters, arbitrary
  blobs, scrapbook styling, handwritten type, doodles, tape, or sticky notes.
  The overview page's `.night-field` glow and the auth pages' pale `grain` field
  are intentional exceptions, not a general invitation to add gradients.
- No rainbow tags, competing accent palette, giant soft shadows, or stacks of
  nested floating cards.
- No eyebrow labels above headings, and no em dashes in product copy or page
  titles. Real state badges are fine.
- No broad `transition-all`; animate only the property that communicates state.
- No new one-off button, field, brand, evidence, or confirmation vocabulary
  when a shared pattern exists.
- Do not use amber as generic decoration or style saved evidence like a draft.

The home page pairs Newsreader headlines and a classroom illustration with
Bricolage body copy and current application screenshots. Follow a single
fictional student from capture through review to retrieval. Keep the product’s
Ink/amber distinction and teacher approval explicit.
