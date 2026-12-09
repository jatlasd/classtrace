# UI registry

This registry records the reusable visual contracts in the current
implementation. `app/globals.css` and the named components are the evidence for
exact values. Update an entry when the implementation changes; do not append
retired variants or implementation history.

## Tokens and shared utilities

Source: `app/globals.css`

| Role | Token or utility | Current use |
|---|---|---|
| Page ground | `base`, `bg-base` | Warm ivory application and landing ground |
| Active surface | `plate`, `.plate` | White, Line border, 16px radius, subtle shadow |
| Inset surface | `well`, `.well` | Pale violet, Line border, 8px radius |
| Quiet / strong rules | `line`, `line-2` | Aubergine at 10% / 24% |
| Primary ink | `fg` | Headings, saved state, durable identity |
| Supporting ink | `fg-2` | Explanations and secondary controls |
| Faint ink | `fg-3` | Metadata and quiet context |
| Live/provisional copy | `live` | Dark amber copy with accessible contrast |
| Live action/node | `live-bright` | Amber action fills, focus, and provisional nodes |
| On-live text | `live-fg` | Dark ink on bright amber |
| Provisional wash | `live-soft` | Mention, set slot, changed state, focus halo |
| Invalid/destructive | `danger`, `danger-soft` | Errors and permanent deletion |
| Strong elevation | `shadow-lift` | Overlays, menus, mobile sheet, live capture glow |
| Field | `.field` | Well input, 44px mobile / 40px desktop, live focus halo |
| Label | `.label` | 13px/18px semibold sentence-case context |
| Question slot | `.slot` | Dashed unset phrase; amber-backed solid set phrase |
| Evidence trace | `.trace`, `.trace-node` | Vertical rule and ink node; `data-live` supports amber |
| Atmospheric field | `.grain` | Pale radial Live Soft / Well treatment on auth and acknowledgement pages |
| Night field | `.night-field` | Landing-only Night band with faint grid and amber/violet glow |

The compatibility Tailwind roles (`background`, `card`, `primary`, and so on)
map back to these tokens. New UI should prefer the redesign's semantic names
and must not reintroduce the former indigo/mint system.

## Typography

Sources: `app/layout.tsx`, `app/globals.css`

| Role | Pattern |
|---|---|
| Loaded family | Bricolage Grotesque with `opsz` and `wdth` axes |
| Product display | `font-display`; optical size 96, `-0.03em` tracking |
| Landing statement | `font-display-wide`; optical size 96, `-0.045em` tracking |
| Compressed display | `font-display-narrow`; width 80, `-0.02em` tracking |
| Body/evidence | 15–17px, usually 1.5–1.6 line height |
| Label/context | `.label`; 13px, semibold |
| Compact technical role | `font-mono`; currently resolves to Bricolage, used for handles, tags, counters, and dates |

Do not require Inter and do not add a separate handwritten, serif, or monospace
family without an approved system change.

## Brand lockup

File: `components/layout/brand-lockup.tsx`

| Property | Pattern |
|---|---|
| Mark | Large circle plus smaller amber lower-right trace node |
| Default tone | Ink circle, amber node, Base ring around node |
| Inverse tone | Base circle, amber node, ink ring around node |
| Wordmark | Bricolage `font-display font-semibold` |
| Sizes | 20/24/32px mark with approximately 17/22/28px wordmark |
| Geometry | Circular; no background tile, border, or shadow |

The mark is decorative beside the visible `ClassTrace` wordmark. Links provide
their destination name. Do not recreate the retired lettered `CT` tile.

## App shell and navigation

Files: `app/app/layout.tsx`,
`components/dashboard/app-shell-navigation.tsx`,
`components/dashboard/app-primary-navigation.tsx`,
`components/dashboard/app-shell-drawer.tsx`

| Property | Pattern |
|---|---|
| Shell | Sticky Base header on every viewport; no desktop sidebar |
| Header frame | `max-w-[1240px]`; 56px mobile, 64px desktop |
| Header frame rule | 1px Line bottom border; opaque Base/95 ground; no `backdrop-filter` because the mobile sheet is a fixed descendant |
| Desktop primary nav | Brand lockup then 15px semibold pill destinations; student quick-jump beside Sign out; Capture shows a session-local amber pending-draft count when needed |
| Desktop active state | Foreground text on a Well pill with `aria-current` |
| Mobile primary nav | Four destinations in the top-right menu; no persistent bottom bar; Capture shows a session-local pending-draft count when needed |
| Mobile Capture | First direct destination in the primary menu |
| Mobile menu | Top-right trigger opens a safe-area-aware rounded-top bottom sheet |
| Drawer contents | Primary navigation, student quick-jump, trust/support links, product boundary copy, Sign out |
| Workspace | No bottom-nav padding and no sidebar offset |

Primary order is Capture, Explore, Students, Settings. The header keeps the
full brand lockup visible at every width. Non-Capture
mobile routes show a quiet route label. The bottom sheet traps focus, supports
Escape/backdrop close, restores trigger focus, and locks body scrolling.

The shared student quick-jump is a labeled combobox over active students in the
current workspace. It matches display name, `@mentionHandle`, and local student
ID; results include class and handle context, support arrow keys/Enter/Escape,
announce result counts, and navigate directly to the selected timeline.

## Surfaces, spacing, and radius

- `.plate`: white, 1px Line border, 16px radius, subtle shadow. Used for the live
  composer, provisional drafts, filter editor, setup/empty surfaces, and class
  management ledgers.
- `.well`: pale violet, 1px Line border, 8px radius. Used for fields, expanded
  management, selected-photo details, secondary evidence, and view controls.
- Ordinary controls use 8px radius. Compact panels commonly use 12px. Full
  rounding is established for major calls to action, search, tabs, filter
  values, and circular icon/identity controls.
- App pages use `px-4 sm:px-6 lg:px-8`; page padding is normally `py-8 lg:py-12`.
  Feed is slightly tighter at `py-5 sm:py-7 lg:py-9`.
- Feed, timeline, and report use `max-w-[880px]`; Explore and Students use
  `max-w-[1100px]`; navigation and landing use `max-w-[1240px]`.
- `shadow-lift` is reserved for true overlays, suggestion menus, the mobile
  sheet, and the active live glow. Do not nest lifted surfaces.

Use the content-specific pattern already implemented: Plate for active or
bounded work, Well for inset structure, trace for chronological evidence,
linked Plate grid for student entry points, divided rows for dense management.

## Buttons, fields, and state

Files: `components/ui/button.tsx`, `components/ui/textarea.tsx`,
`components/ui/badge.tsx`, `components/ui/confirmation-panel.tsx`

### Buttons

| Variant | Pattern |
|---|---|
| `default` | Live Bright fill with Live Ink; advances active work |
| `solid` | Ink fill with Base text; durable/commit action |
| `outline` | Strong Line border, transparent ground |
| `secondary` | Well fill |
| `ghost` | Supporting ink with Plate hover |
| `destructive` | Danger border/copy, fills Danger on hover |
| `link` | Ink underline with stronger hover decoration |

Default height is 44px on mobile and 40px at `lg`; smaller and icon sizes follow
the same mobile-target logic. Shared buttons use an 8px radius, while specific
high-emphasis actions and filter/navigation controls opt into full rounding.
Focus is a Live Bright ring with Base offset. Active press shifts by one pixel.
Pending labels use an ellipsis.

### Fields

`.field` is the shared input contract: Well background, Strong Line border, 8px
radius, 44px mobile / 40px desktop minimum height, 16px mobile / 15px desktop
text, Faint Ink placeholder, and Live Bright border with a four-pixel Live Soft
focus halo. `Textarea` adds relaxed leading and an 80px minimum height.

Visible labels use `.label text-fg-2`. Invalid fields add Danger and adjacent
accessible error copy. Search may opt into full rounding. Multi-select values
use Live Soft pills with named, keyboard-reachable removal controls.

### Badges and confirmation

Badges are full pills. `live` is amber; `validated` is Ink on Base. Other
variants use Line, Well, or supporting ink without introducing new colors.
Inline confirmation uses a rounded panel with a semantic left rule: Well for
ordinary confirmation, Danger Soft for destructive confirmation. Escape cancels
and focus returns to the trigger where the owner supports it.

## Capture composer

File: `components/dashboard/quick-capture-card.tsx`

- One Plate inside an `880px` feed. The amber “What happened?” label and node
  establish the live moment.
- The sentence input uses 23px Bricolage, 34px line height, and a two-line
  minimum. Textarea and mention highlighter share exact metrics.
- Resolved mentions use dark amber on Live Soft. Tags use supporting ink.
- Typing `#` suggests normalized tags already used in active workspace evidence,
  with prefix matches first; teachers may still enter a new tag.
- With content, the Plate receives `glow-live`: amber border/focus halo and a
  restrained amber-tinted lift.
- Photo inputs stay visually hidden; Camera / Library are quiet actions with
  explicit Take photo with camera / Choose photo from library accessible
  names. On phones these actions share a compact wrapping row with Capture
  while retaining practical touch targets.
  A selected photo appears in a Well with local-only copy and replace/remove.
- Student-resolution guidance is explicit. Capture is enabled only for a valid
  one-student path, one unresolved mention that can be resolved in review, or a
  photo-only draft to be assigned during review.
- The Capture action is a full-rounded amber button. Capture creates a temporary
  draft; it does not persist evidence.

Do not turn the composer into a multi-field form or separate its guidance into
decorative controls.

## Draft review queue and approval

Files: `components/dashboard/draft-review-queue.tsx`,
`components/dashboard/evidence-capture-card.tsx`,
`components/dashboard/interpretation-review-panel.tsx`,
`components/dashboard/student-resolution-field.tsx`

- Captured drafts live behind a counted Drafts to review pill below the composer
  and remain separate from saved-feed filtering. Capture confirmation is a
  transient toast with a direct Review action. Drafts never render inline, so
  a long post-class queue does not lengthen the Capture page.
- The queue is an anchored dialog at desktop and a bottom sheet on mobile. Rows
  stay compact and show student, age, note, concise filing result, optional
  photo state, and any correction requirement. The queue scrolls when several
  drafts accumulate, and only one row expands at a time.
- Inside an expanded row, Edit original capture and Delete draft are quiet `xs`
  ghost actions at the right, icon-only below `sm`.
- An ordinary expanded draft is a prepared record: the exact Evidence note at 17px, then
  a Well “Filed as” line with the shared evidence-type pill, compact details
  and tags, and the evidence date. Follow-up and photo state follow when
  present. Optional absent values disappear.
- “Approve and save” is the dominant full-rounded ink action; “Edit note or
  details” is a ghost action that expands the detailed fields in place.
  Parser confidence or `needsTeacherValidation` alone does not force editing.
- Unsaveable or semantically unresolved drafts expose the necessary correction
  controls and do not offer a misleading approval action. Student resolution
  and follow-up use Live Soft or an amber semantic left rule. Delete uses
  explicit confirmation.
- A missing restored photo remains an actionable Danger state until reattached
  or explicitly omitted where a note remains.
- After a teacher approves or deletes the expanded draft, focus moves to the
  next surviving collapsed row; when the queue empties, Capture regains focus.
  Passive midnight expiry never steals focus from elsewhere.
- Successful saves use a transient toast, separate from feed results and
  filters, linking to the student's trace.

Never make parser suggestions look saved. Only the reviewed Evidence note,
reviewed structured values, and validated photo cross into permanent evidence.

## Feed and saved evidence trace

Files: `components/dashboard/evidence-feed.tsx`,
`components/dashboard/evidence-feed-header.tsx`,
`components/dashboard/evidence-feed-controls.tsx`,
`components/dashboard/saved-evidence-row.tsx`

- Capture is one focused `880px` journal: the live composer, the counted
  Drafts to review pill when drafts exist, then Saved evidence.
- Search is an explicitly submitted, full-rounded field beside the Saved
  evidence heading at `sm`, with a visually hidden label.
  Applied search and page state stay in client state and never enter the URL.
  Draft edits remain local until Search is submitted.
- Saved records alone appear in the feed's open `.trace` motif with ink nodes.
- Saved records are grouped by sticky calendar-date label headings. Student
  identity (1.15rem display) leads, followed by class, approved note, compact details/tags, optional photo,
  and a quiet Delete action.
- Saved feed rows do not repeat a Validated badge. Their location below the
  saved-date heading and accessible article label establish permanence.
- Delete remains visible on touch layouts and may recede until row hover/focus
  at desktop. Permanent confirmation uses Danger Soft and explicit copy.
- Work samples are bounded and uncropped beside text from `sm`, below text on
  smaller screens. Photo-only records remain supported.
- Twenty-record pagination uses compact controls by the result heading and full
  Newer evidence / Older evidence actions below the trace. Both retain the
  applied search and target the result heading.

## Shared evidence presentation

Files: `components/evidence/evidence-record-content.tsx`,
`components/evidence/evidence-classification.tsx`,
`components/evidence/validated-stamp.tsx`,
`components/evidence/photo-thumbnail.tsx`

- The teacher-approved Evidence note or legacy summary is the first reading
  target: 15px compact, 16px default, or 17px journal with 1.5–1.55 leading.
- Structured summary appears only where it adds information. Legacy-only copy is
  labeled honestly.
- Evidence type is a small neutral bordered pill with an icon and visible label.
  The seven saved classifications use stable concept icons; unknown historical
  strings keep their original text with a neutral tag icon. Class, topic,
  performance, behavior, and tags use compact Bricolage technical text; tags
  are not colored chips.
- Follow-up is 13px supporting copy with an amber left rule and live label.
- The Validated stamp is an ink circle/check plus the word “Validated.”
- Default photos are 96/112px rounded thumbnails with cover cropping; feed work
  samples use bounded, proportion-preserving `object-contain` previews.
- Expansion uses an Ink 90% backdrop, contained image, 44px close control,
  Escape/backdrop close, scroll lock, and trigger-focus restoration.
- Printed photos show the full image without interactive affordances.

Reuse this component set in every authenticated read surface.

## Explore

Files: `components/explore/explore-evidence-page.tsx`,
`components/explore/explore-multi-select.tsx`,
`components/explore/explore-report-view.tsx`

- `1100px` page led by the prominent sentence
  “Show me evidence for … tagged … from …”; the page `h1` is screen-reader
  only and the navigation marks Explore as current.
- Every phrase is a `.slot` button. Unset slots use a dashed underline; set
  slots use a solid amber underline plus Live Soft fill. Activating a slot opens
  the filter editor and focuses its field.
- Filters is an outline/Well disclosure. Evidence / Group by student use a
  full-rounded Well toggle with the selected view in Ink.
- The optional filter editor is one Plate split into Who / What / When columns
  at `md`, stacked with rules below that breakpoint.
- Student, class-at-capture, tag, evidence type, and topic selectors are
  searchable multi-selects; type and topic sit in the What column and add
  "as …" / "about …" slots to the sentence only when set. Date and photo use
  `.field`. Secondary tag groups and exclusion appear only
  when requested.
- The Plate footer uses a light Well, Clear filters, Close, and explicit Show
  results / Update results. Draft edits never query implicitly.
- Unapplied changes use an amber-bordered Live Soft status. Query failures use
  Danger Soft and retain the last successful results.
- Result counts, ordering, and applied-filter pills stay at the result heading.
  Evidence results use the open trace. Grouped students use divided rows and
  reveal supporting evidence inside a rounded Well.
- Explore state is transient. View changes and pagination use the applied query,
  and applying filters collapses the editor and focuses results.
- An outline `sm` Print report action sits beside the result counts. It is
  disabled with unapplied edits or no matches. It loads the applied question
  into an in-page report view (no URL change): "Evidence report" heading, the
  question in words, matching count, Prepared date, a printed notice when the
  300-entry cap truncates, then the shared report body (summary, Organize by
  with Student as the default; Explore reports always name students, even
  when one student matches, and every printed entry carries its student's name
  under the date so continuation pages stay attributable; printed pages repeat
  "Evidence report" and "Page N of M" in the foot margin; include controls,
  print rules). Back to results restores the same results and refocuses Print
  report.

Do not replace the sentence with standing dashboard controls, metric cards,
charts, summaries, or database-filter jargon.

## Students and roster

Files: `app/app/roster/page.tsx`,
`components/roster/class-roster-manager.tsx`,
`components/roster/roster-student-row.tsx`,
`components/roster/manual-student-entry-form.tsx`

- `1100px` page with a large Students or class name and direct supporting copy.
  Class and archived views carry a Students breadcrumb instead of a back link.
- The overview groups students beneath class headings. Student entry points are
  small linked Plates in a responsive `sm:grid-cols-2 lg:grid-cols-3` grid, with
  name, handle, saved-observation count, relative last-noted day, and arrow.
  A last note 14 or more days old renders in semibold dark amber (`RelativeDay`
  computes relative days client-side after hydration). Counts come from one
  workspace-scoped `groupBy` over active evidence for active students.
- Each class heading carries its student count and Manage class link. New class
  and archived classes remain quiet inline actions after the sections.
- Empty first-class setup uses one Plate. Capture readiness uses an amber action
  or a Live Soft explanatory panel.
- Inside a class, students live in one Plate with divided rows. Each row has an
  Ink initials circle, name, compact handle metadata, and Manage.
- Manage expands a dashed-top Well with edit/archive/delete controls. Add student
  is the final row and expands an inline Well.
- Bulk paste and Class settings are separate ruled disclosure rows beneath the
  roster Plate.
- Manual entry leads with Student name; derived handle and local ID are under
  Optional details. Shared `.field` and Button patterns apply.
- Needs-class and destructive states may use semantic amber or Danger left
  rules. Actions and long content remain reachable without hover.

Do not convert the student grid into metrics, add class-scoped capture, or make
each dense management row an independently floating card.

## Student timeline and report

Files: `components/students/student-timeline-page.tsx`,
`components/students/student-report-page.tsx`,
`components/reports/evidence-report-body.tsx`,
`components/students/student-report-filters.tsx`,
`components/students/student-evidence-filter-fields.tsx`

- Both use an `880px` work area.
- The timeline opens with Students/class breadcrumb context, a large student
  name with an amber full-rounded “Capture for …” action, then count, date span,
  and relative last-noted day, then outline `sm` Print report / Export CSV /
  Switch student actions.
- A ruled summary row appears when the student has follow-ups or tags: the
  follow-up count with an amber rule, and up to four most-used tags as pill
  buttons (with counts) that filter the timeline by that tag.
- One search row follows (visually hidden “Find in this timeline” heading and
  label): full-rounded search, Search, and a Filters pill (icon-only below
  `sm`). Type, student-specific Topic, tag multi-select, and From/To inputs sit
  in the Filters disclosure and apply explicitly. Timeline and report filters use
  client state and workspace-scoped Server Actions. The shared filter fields
  validate dates on the client before submission.
- The Evidence heading shows the matching count and compact Newer/Older paging;
  a filtered timeline with matches adds an outline Print these results button.
  It passes applied filters through a single-use session handoff and opens the
  dedicated report URL. Full paging repeats below the trace. Successful queries
  move focus to the Evidence heading and announce the result count and page.
- Timeline, empty-state, and report Capture actions preserve the active student
  in the Capture URL. The feed validates that value within the current
  workspace, selects the mention in the composer, and focuses the composer; an
  unavailable value falls back to generic Capture with a safe message.
- Evidence is grouped by sticky month labels and uses the open trace with Ink
  nodes. Each entry shows date, approved content, compact details, optional
  photo, and follow-up; the saved trace itself establishes permanence.
- A student with no history retains the capture-oriented empty state without
  retrieval controls. A filtered trace with no matches instead offers a clear
  action. Header summary, header Print report, and export always describe full
  history.
- The report uses a strong ruled header (student name, then an "Evidence report"
  line with handle and class; the readable Period and Prepared date sit at the
  right, with "All dates" when no date range applies; a filtered report adds
  a printed "Filtered to" line naming type, topic, tags as "#a or #b", and
  search text with the match count), and a screen-only Filters toggle that opens
  the filter Well (search text plus the shared filter fields, Apply filters,
  Clear filters). A timeline handoff prefills and opens the Well. While edits
  are unapplied or a handoff is pending or failed, a status line appears under
  the toggle, Print / Save as PDF is disabled, and a browser print shows only
  a "This report was not printed" notice. Then a
  screen-only ruled
  bar with an "Organize by" radio group (Date by month, Evidence type, Topic),
  the included-entry count, and Include all / Include none.
- A Summary section follows: Entries, Date span, With photo, and Follow-ups
  facts; dot-leader count lists for evidence type, performance, behavior, and
  tags (empty lists are omitted); and a dated follow-up list. Counts cover only
  included entries. No charts.
- Evidence renders as ruled groups, oldest to newest within each group. Each
  entry keeps the explicit Validated stamp and a screen-only labeled Include
  checkbox; excluded entries dim on screen. Each entry appears in one group.
- Print removes shell/footer controls, the organize/include controls, excluded
  entries, and fully excluded groups; flattens colors; hides trace decoration;
  expands images appropriately; prevents entry splitting; keeps group headings
  with their entries; narrows the date column; and adds a plain
  included-of-total footer line that stays on the page with the final entry.
  Browsers that support page margin boxes repeat "<Student> · Evidence report"
  and "Page N of M" at the foot of every printed page.

## Landing page

Files: `app/page.tsx`, `components/landing/*`,
`components/layout/site-footer.tsx`

- Night header with the inverse lockup, in-page anchors, a quiet Sign in, and a
  Live Bright invited sign-up. Sticky from `md`; below `md` the anchors wrap to
  a second ruled row instead of hiding.
- `1280px` composition; sections use 64px rhythm, 96px at `lg`.
- Hero: `.night-field` band, Wide Display statement with "one
  student." in Live Bright, the overview video as the Live Bright primary
  action and invited sign-up as the outline action, then a `BrowserScreen`
  student page with a
  `PhoneScreen` capture overlapping it and straddling into Base.
- Built-in rules: four checked rules in a ruled grid (one-up, two-up at `sm`,
  four-up at `lg`) with no visible header. They are guarantees, not metrics; do
  not restyle them as large numerals.
- Capture / Review / Report: alternating two-column rows, each with a real
  screenshot on a Live Soft (provisional) or Well (saved) panel. The step
  number sits inside the heading, colored Live Bright (draft) or Ink (saved). Review shows
  one parse example whose mappings are tested against the real parser.
  Screenshots use `placeholder="blur"` with inline `blurDataURL`s; regenerate
  them when a screenshot changes.
- Explore: Night band, headline and a ruled Who/What/When/How list beside a
  screenshot of a filled-in Explore question.
- Phone use: Live Soft band with two slightly rotated phone screenshots.
- Boundaries: headline row, then a 3-column grid of Plate tiles.
- Invitation: full Live Bright band with a Night primary action.
- Footer is a quiet Line rule with beta identity and trust/access links.

Screenshots live in `public/landing/` and are captured from the local demo
workspace. Replace them when the app UI changes; never mock a capability, use
real student names, or add classroom decoration or orchestrated motion.

## Overview page

Files: `app/demo/page.tsx`, `components/demo/overview-player.tsx`

- Public `/demo` page linked from the landing hero. Reuses the landing header,
  skip link, and footer; `main` is one `.night-field` band.
- Centered header: Wide Display "Meet ClassTrace." and a one-sentence summary.
  Keep it centered so it never reads as a shifted copy of the left-aligned
  landing hero. The video frame is sized to keep the whole poster and play
  button above the fold
  (`min(100%, 70rem, max(24rem, (100svh − 20rem) × 16/9))`); very short
  viewports keep a 24rem minimum and scroll instead.
- The poster is the video's own title card (`public/demo/overview-title.jpg`,
  also the Open Graph image) behind a Live Bright "Watch the overview" button.
  Nothing loads from YouTube until a play control is pressed; the frame then
  swaps in a `youtube-nocookie.com` iframe, scrolls it into view, and moves
  focus to it. Never autoplay on page load.
- Chapters: six real frames from the video (`public/demo/chapters/`) in a
  two/three/six-column grid. Each starts the video at a sentence boundary.
  Descriptions paraphrase the narration; do not add claims the video does not
  make.
- A native `details` transcript matches the narration word for word.
- No call to action beyond the shared header and footer access links.

## Settings and feedback

Files: `app/app/settings/page.tsx`,
`components/settings/help-feedback-form.tsx`

- `1100px` page with an Ink-ruled heading. At `xl`, the Help and feedback Plate
  sits beside a 20rem account/resources column; the sections stack below that
  breakpoint.
- The feedback form uses shared Fields, a Plate-backed description textarea,
  adjacent field errors, a focused full-form alert after failure, and a live
  status after success. Validation and delivery failure preserve teacher-entered
  values; success clears the category, description, and any attached error
  reference while preserving the reply email.
- An attached error reference is read-only compact technical text in a ruled
  row. It never becomes an editable diagnostic field.
- Account/workspace context uses a Well, trust links use a divided Plate, and
  Sign out remains a quiet ruled section. Do not turn these facts into metrics,
  tabs, or a settings card grid.

## Acknowledgement, recovery, and operator surfaces

Files: `components/beta-agreement/beta-acknowledgement-flow.tsx`,
`components/errors/unexpected-error-fallback.tsx`,
`components/operator/operator-console.tsx`

- The beta acknowledgement shows exactly one numbered step in one bordered
  Plate-like surface. Its Well checkbox row, explicit error, next-step heading
  focus, and no-partial-persistence behavior remain part of the contract.
- Unexpected-error recovery uses one `760px` Plate with direct copy, a safe
  selectable reference, Retry, and Report this problem. It does not expose
  technical details.
- The operator console stays utilitarian: a bounded ruled user directory with
  optional name/email filtering, safe account metadata and counts, a selected
  account detail, and visibly separate guarded demo, database-deletion, and
  identity-deletion operations. Non-empty demo replacement repeats the target
  email after an explicit dataset-summary warning. Changing the directory filter
  or page clears the selected account and every typed confirmation. The console
  is direct-URL-only and must not adopt dashboard ornament or merge database and
  identity deletion.

## Public information pages

File: `components/public/public-info-page.tsx`

Public trust/support pages use Well as the page ground, a `max-w-6xl` frame, a
numbered left in-page index at `lg`, and a narrow article with Ink rules. Page
and section headings use Bricolage Display. Important notes use a Live Bright
semantic left rule on Live Soft; action links are small Plates. The layout
stacks naturally on mobile and shares the footer.

## Accessibility and motion contract

- Every route has one semantic `main`. Where a layout provides a skip link, it
  targets `main#main-content`. Navigation is named, active destinations use
  `aria-current`, icon controls have accessible names, focus remains visible,
  and errors are explicit.
- Color never acts alone. Live/saved state has text and node position; validation
  has a check and label; selection has pressed state and shape.
- Targets approach 44px on mobile. Long teacher text and identifiers wrap.
- Mobile sheet and image dialog manage focus, Escape, backdrop close, and body
  scroll intentionally.
- Only the sheet entrance and capture caret have custom keyframes. The global
  reduced-motion rule shortens all animation and transition duration.
- Printable reports remove app chrome and preserve complete evidence entries.

## Update rule

Implementation is authoritative. Update an existing entry when a reusable
contract changes. Add an entry only for a genuinely new shared component type.
Do not preserve retired palette names, navigation models, brand marks, or
component rules as compatibility guidance.
