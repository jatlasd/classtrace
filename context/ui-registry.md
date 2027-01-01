# UI registry

This registry records the reusable visual contracts in the current
implementation. `app/globals.css` and the named components are the evidence for
exact values. Update an entry when the implementation changes; do not append
retired variants or implementation history.

## Tokens and shared utilities

Source: `app/globals.css`

| Role | Token or utility | Current use |
|---|---|---|
| Page ground | `base`, `bg-base` | Paper application and landing ground |
| Active surface | `plate`, `.plate` | White, Line border, 16px radius, subtle shadow |
| Inset surface | `well`, `.well` | Sea glass, Line border, 8px radius |
| Quiet / strong rules | `line`, `line-2` | Petrol at 14% / 30% |
| Primary ink | `fg` | Headings, saved state, durable identity |
| Supporting ink | `fg-2` | Explanations and secondary controls |
| Faint ink | `fg-3` | Metadata and quiet context |
| Live/provisional copy | `live` | Petrol labels |
| Attention | `live-bright` | Marigold action or state cue |
| On-live text | `live-fg` | Petrol on marigold |
| Provisional wash | `live-soft` | Sea glass tint for mentions, changed state and focus |
| Evidence type | `behavior`, `support`, `contact` and `-soft` pairs | Type marks and labels only |
| Invalid/destructive | `danger`, `danger-soft` | Errors and permanent deletion |
| Strong elevation | `shadow-lift` | Overlays, menus, mobile sheets, landing screenshots |
| Field | `.field` | White input, 44px mobile / 40px desktop, live focus halo |
| Label | `.label` | 13px/18px semibold sentence-case context |
| Evidence trace | `.trace`, `.trace-node` | Vertical rule positioned by `--trace-x`; `.trace-node` draws the landing sample's ink node, the student timeline uses type marks |
| Dark surface | `bg-night` | Petrol with paper text and sea glass supporting copy |

## Typography

Source: `app/globals.css`

| Role | Pattern |
|---|---|
| Editorial and report titles | `font-editorial` uses Georgia Regular with −0.04em tracking |
| Operational headings | `font-display` tightens system sans tracking to −0.02em |
| Body/evidence | Segoe UI or system sans, 15–17px, usually 1.5–1.6 line height |
| Label/context | `.label` sets 13px semibold |
| Handles, tags, counters and dates | `font-mono` uses the same system sans |

## Brand lockup

`components/layout/brand-lockup.tsx` selects the artwork from `public/brand/`.
The signature is 144, 164 or 188px wide. Below 640px, the 34px-wide elephant
keeps the same accessible name. Print uses the 144px signature. The video
uses the paper reverse signature on petrol. Follow `DESIGN.md` for clearance
and icon sizes.

## App shell and navigation

Files: `app/app/layout.tsx`,
`components/dashboard/app-shell-navigation.tsx`,
`components/dashboard/app-primary-navigation.tsx`,
`components/dashboard/app-tab-bar.tsx`

| Property | Pattern |
|---|---|
| Shell | Sticky Base header at `lg`; fixed bottom tab bar below it; no sidebar |
| Header frame | `max-w-[1240px]`; 64px |
| Header frame rule | 1px Line bottom border; opaque Base/95 ground; no `backdrop-filter` because the tab bar is a fixed descendant |
| Desktop primary nav | Brand lockup then 15px semibold pill destinations; student quick-jump beside Sign out; Capture shows a petrol count of open drafts when needed |
| Desktop active state | Foreground text on a Well pill with `aria-current` |
| Tab bar | Four equal 56px links on Base with a 1px Line top border; 20px icon over a 12px semibold label |
| Tab bar active state | Icon on a 28px Well pill with `aria-current`; tapping the open page's tab scrolls to the top |
| Tab bar draft count | Petrol badge on the Capture icon; the link's name gives the number of drafts |
| Workspace | Padded by `--app-tab-bar`, which includes the safe area and is zero at `lg` |

Primary order is Capture, Explore, Students, Settings. Below `lg` there is no
header or route label. Sign out and trust/support links are in Settings, and the
site footer carries the brand.

The shared student quick-jump is a labeled combobox over active students in the
current workspace. It matches display name, `@mentionHandle`, and local student
ID; results include class and handle context, support arrow keys/Enter/Escape,
announce result counts, and navigate directly to the selected timeline.
Results open inline inside the student switcher and over the page elsewhere.
Below `lg` it sits at the top of Students.

## Surfaces, spacing, and radius

- `.plate`: white, 1px Line border, 16px radius, subtle shadow. Used for
  provisional drafts, filter editors, setup/empty surfaces and roster forms.
- `.well`: sea glass, 1px Line border, 8px radius. Used for fields, expanded
  management, selected-photo details, secondary evidence, and view controls.
- Ordinary controls use 8px radius. Compact panels commonly use 12px. Full
  rounding is established for major calls to action, search, tabs, filter
  values, and circular icon/identity controls.
- App pages use `px-4 sm:px-6 lg:px-8`; Explore, Students and Settings use `py-6 lg:py-10`.
  Feed is slightly tighter at `py-5 sm:py-8 lg:py-10`.
- Timeline and report use `max-w-[880px]`; Explore and Students use
  `max-w-[1100px]`; desktop Feed and navigation use `max-w-[1240px]`.
- `shadow-lift` is used for landing screenshots, overlays, menus and mobile
  sheets. Do not nest lifted surfaces.

Use the content-specific pattern already implemented: Plate for active or
bounded work, Well for inset structure, trace for chronological evidence,
and divided rows for student lists and dense management.

## Buttons, fields, and state

Files: `components/ui/button.tsx`, `components/ui/textarea.tsx`,
`components/ui/confirmation-panel.tsx`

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
Focus is a petrol ring with Base offset. Active press shifts by one pixel.
Pending labels use an ellipsis.

### Fields

`.field` is the shared input contract: White background, Strong Line border, 8px
radius, 44px mobile / 40px desktop minimum height, 16px mobile / 15px desktop
text, Faint Ink placeholder, and petrol border with a four-pixel Live Soft
focus halo. `Textarea` adds relaxed leading and an 80px minimum height.

Visible labels use `.label text-fg-2`. Invalid fields add Danger and adjacent
accessible error copy. Search may opt into full rounding. Multi-select values
use Live Soft pills with named, keyboard-reachable removal controls.

### Confirmation

Inline confirmation uses a rounded panel with a semantic left rule: Well for
ordinary confirmation, Danger Soft for destructive confirmation. Escape cancels
and restores trigger focus. Student archive and deletion focus Cancel first.

## Capture composer

File: `components/dashboard/quick-capture-card.tsx`

- The ink composer contains a labeled white sentence field with sea glass focus,
  18px system sans, 28px leading and a three-line minimum. The mention
  highlighter and textarea share metrics.
- Choose a student inserts a roster mention without replacing existing text.
  Typed mentions still work. The matched name and class, or the number of
  students, then sits beside Add, which puts another student next to the names.
  Typing `#` suggests existing tags with prefix matches first and allows new tags.
- Camera and library buttons operate hidden file inputs. A local photo preview
  includes privacy guidance, replacement and removal.
- Capture and Ctrl/Command+Enter create one draft for each student and refocus
  the composer. An unmatched mention or an unassigned photo can proceed to
  review.
- “Approve and save” is the quieter outlined button, at the far side from
  Capture, and has no shortcut. It is enabled for one matched student with
  nothing left to settle, and absent for several. “Files as” shows the type and
  details that will be saved; “Saves” shows the note when taking out an @ name
  or a line break changed it. Under 360px the two buttons stack at full width.
- Approving clears the composer at once. A toast says it is saving until there
  is an answer, then confirms or offers Review of the draft it became.
- With several students, the line above Capture names everyone who gets the
  note. Names that are not side by side, or more than ten, block capture. A photo
  waits for "Use for all" or removal, and asks again when a student it was not
  confirmed for is named.
- What is written stays through navigation, separately for the Feed and each
  student, until it is captured, removed or the page is reloaded.
- With a fixed `student`, the heading names them, the picker and `@` suggestions
  go, and any other `@` name blocks capture.

## Student capture dialog

File: `components/students/use-student-capture.tsx`

- Student timeline and report pages open the capture card in a dialog and render
  it once per page. It stays mounted while closed, so it can focus the note in
  the same tap.
- It opens at the top of the screen, focuses the note, traps focus, closes from
  Escape, the backdrop or its close button, and returns focus to its opener.
- Capturing closes it and shows the shared toast with Review, which opens that
  draft on the Feed. Approving closes it too, and the page loads the new record
  once it is saved. A report with unapplied filters waits until they are applied
  or undone.
- Until every active student has a class, Capture opens Students instead.

## Toast

File: `components/ui/toast.tsx`

- One message, an optional action and Dismiss, in a `shadow-lift` Plate above the
  tab bar on mobile and at the bottom right on desktop. Its owner sets how long
  it stays. Notices leave out the check mark.

## Draft review queue and approval

Files: `components/dashboard/draft-review-queue.tsx`,
`components/dashboard/evidence-capture-card.tsx`,
`components/dashboard/interpretation-review-panel.tsx`,
`components/dashboard/review-filing.tsx`,
`components/dashboard/student-resolution-field.tsx`,
`components/dashboard/draft-decisions.tsx`

- A counted heading and scrollable list show drafts, their capture times, note
  previews, filing and photo state. The line under the heading says they are
  synced and kept for seven days, or that some are only on this device. A row marks
  a draft that has not synced and one that expires within a day. A marigold dot
  names what a draft still needs, such as “Needs a student”, “Unsaved changes”
  or “Not saved” after a failed approval. Each row and the
  transient Review action open the selected draft directly.
- The centered dialog shows a list beside the selected record at `md` when
  there are multiple drafts. Smaller screens use previous/next controls and
  phones use a bottom sheet. With several drafts the dialog keeps one size, so
  the controls stay put. Closing returns focus to the opener.
- The record leads with identity, handle and class beside Change student and a
  delete icon button. The Evidence note is 20px, or 17px when long, and is
  edited in place. Done closes a field's editor and saves nothing. While any
  change is unsaved, the sticky bar says so and offers Cancel and Save changes
  in place of approval, for every field at once. Closing the review, switching
  drafts and reloading keep unsaved changes; Cancel discards them. Escape in the
  note closes its field like Done and keeps the text.
- Filed as uses ruled rows: label, value, reason. The reason quotes the note,
  as in `From “struggled”` or `Best guess from “prompt”`. The evidence type is
  a native select beside its type mark and the date a native date input. Topic,
  Performance, Behavior, Tags and Follow-up open one inline editor at a time;
  Performance and Behavior add choice buttons. Escape restores that value and
  Enter in a single-line field presses Done. A changed row reads “You changed this from …” or “Added by
  you” with Undo.
- Editing the note leaves the filing alone. If the new wording reads
  differently, a Live Soft panel names the difference and offers Use new
  reading. It never offers to replace a corrected value.
- A change from another device updates the open review in place with a brief
  “Updated from another device.” notice. Approval then ignores presses for
  700ms, as it does after a save.
- When two devices change a draft at once, both versions stay in the list. Each
  carries a Live Soft line asking the teacher to delete the one they don’t
  need, and review stays on the version being edited here. A draft approved,
  deleted or expired elsewhere while this device has different or unsaved work
  offers Keep as a new draft or Delete, which replaces the rest of the review
  and its Approve button. So does a draft whose other version is already saved.
- An unmatched student shows “Who is @handle?” with up to three Did you mean
  matches. Someone else opens roster search and student creation. Nothing is
  matched until the teacher chooses.
- Change student opens the same search under the current name. Until the
  teacher chooses or presses Keep student or Escape, the draft reads “Changing
  student” and cannot be approved. A chosen student who leaves the roster must
  be chosen again; the draft never falls back to the student it was moved from.
- Approve and save sits in a sticky bar. When a student, photo, note, type or
  date is unsettled, the same button is outlined, names the step and moves
  focus there. Ctrl/Command+Enter presses the visible button.
- An approval that fails keeps its reason with the draft. If the teacher has
  moved on, a notice names the student and the row reads “Not saved”.
- After a save, the next record ignores approval for 700ms from when it is
  painted, so a late second tap cannot approve a record the teacher has not
  seen.
- Follow-up suggestions use supporting ink and the label “Suggestion, not
  saved”. They never prefill Follow-up notes and disappear once the teacher
  changes the note or performance. The marigold rule is only for follow-ups
  the teacher wrote.
- A photo that has not arrived from another device, or is missing, blocks
  approval until it arrives, is reattached or is explicitly omitted when a note
  remains. Removing the sole photo of an otherwise empty
  draft requires confirmation.
- Approve and save or confirmed deletion focuses the next surviving record.
  The final removal returns focus to capture. Passive expiry leaves unrelated
  focus alone. Save confirmation links to the student's trace, replacing the
  expiry line in the dialog header while drafts remain.

## Draft code

Files: `components/drafts/connect-browser.tsx`,
`components/settings/draft-code-settings.tsx`

- A browser without the code shows the connect form with the drafts on the Feed
  and in Settings. It says how many drafts are waiting, where to find the code,
  and accepts the code in any case or spacing. Dashes appear as the teacher types
  or pastes. The field is plain text, not a password field, so a password manager
  does not store it.
- A connected page that cannot open some drafts says how many in a sea glass
  notice below the composer, asks for a reload, and says nothing was deleted.
- With no drafts waiting, the form offers Make a new code directly and says that
  other connected browsers will ask for the new one. With drafts waiting,
  “No device has the code” toggles a disclosure with an outlined Cancel and close button. Its confirmation states
  that waiting drafts will be deleted and saved evidence is not affected.
- After creating a code, Capture reminds the teacher to keep a private copy or connect another browser until they dismiss it or view the code in Settings. Dismissing it does not count as viewing the code. Sign-out always confirms, and removes nothing while ClassTrace can't be reached. Its panel is destructive (“Sign out anyway”) only when unsaved work or an unfinished capture would be lost, saved drafts need a code made here and never viewed, or drafts could not be checked. Otherwise it is neutral (“Sign out now”). “Stay signed in” always has the focus.
- Settings shows the code only on request, in a Well, with Hide draft code
  beside it. There is no copy button.

## Feed and saved evidence trace

Files: `components/dashboard/evidence-feed.tsx`,
`components/dashboard/evidence-feed-header.tsx`,
`components/dashboard/evidence-feed-controls.tsx`,
`components/dashboard/saved-evidence-section.tsx`,
`components/dashboard/saved-evidence-row.tsx`

- At `lg` the Feed uses a 1240px two-column layout. The sticky composer and
  draft list occupy two fifths of the available width. Smaller screens stack
  them above Saved evidence within 44rem.
- Search applies only on submission. Applied queries and pagination stay out
  of the URL. A visible Clear search action resets an applied query.
- Sticky day headings separate ruled rows with a 36/40px evidence type mark in
  the left gutter, then the linked name, type label and class.
  Each row leads with the approved note and supports details, tags, follow-up
  and an optional photo.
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
- `EvidenceTypeMark` is a round icon colored by family; `EvidenceClassification`
  adds the visible label. Feed and timeline rows place the mark in the gutter
  and the label before the note. Explore shows both above the note. Reports and
  draft review keep the type with the other details. Draft review shows the
  mark beside the type and print omits it.
- The seven saved classifications use stable concept icons. Unknown historical
  strings keep their original text with a neutral tag icon. Records without a
  type use a neutral camera mark in the gutter. Class, topic,
  performance, behavior, and tags use compact system sans text; tags
  are not colored chips.
- Follow-up is 13px supporting copy with a marigold left rule and live label.
- The Validated stamp is an ink circle/check plus the word “Validated.”
- Default photos are 96/112px rounded thumbnails with cover cropping; feed work
  samples use bounded, proportion-preserving `object-contain` previews.
- Expansion uses an Ink 90% backdrop, contained image, 44px close control,
  Escape/backdrop close, scroll lock, and trigger-focus restoration.
- Printed photos show the full image without interactive affordances.

Reuse this component set in every authenticated read surface.

## Explore

Files: `components/explore/explore-evidence-page.tsx`,
`components/explore/explore-filters.tsx`,
`components/explore/explore-multi-select.tsx`,
`components/explore/explore-report-view.tsx`

- The `1100px` page opens with a visible Explore heading and Print report.
  An Ink filter bar exposes Student, Date, Tags, Class, Evidence type, Topic,
  and Photo. Below `lg`, More reveals the last four categories. Sea glass
  marks the open category. A dot marks a selection in the draft.
- The editor opens one category at a time. Student, class at capture, type,
  and topic use searchable lists. Tag selection offers all/any matching,
  an optional complementary group and exclusions. Date and Photo use radio
  choices. Exact dates and ranges use labeled date fields.
- The plain-language search preview sits alongside the editor at `md` and
  above, and below it on smaller screens. Close preserves unfinished changes.
  Undo changes restores the applied query. Clear filters stages a reset.
  Only Show results or Update results applies edits. Invalid dates block
  submission even while another category is open.
- The counted Evidence and By student buttons sit above the applied filters.
  Applied filters reopen the corresponding editor. Records align name and
  class, note and photo, and date on desktop. On phones the note follows the
  name and date. Alphabetical student rows expand via the matching record
  count to show supporting evidence in a white bordered panel. When a student has moved
  classes, distinguish the class recorded at capture from the current class.
- Explore state is transient. View changes and pagination use the applied
  query. Applying filters closes the editor and focuses results. Failures
  retain the last successful results and offer Retry.
- The outline Print report action is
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

Keep the records central. Avoid metric cards, charts, generated summaries,
and database-filter jargon.

## Students and roster

Files: `app/app/roster/page.tsx`,
`components/roster/class-roster-manager.tsx`,
`components/roster/roster-student-row.tsx`,
`components/roster/manual-student-entry-form.tsx`

- The `1100px` overview pairs a sticky class index and counts with grouped
  linked student rows. On smaller screens Jump to class discloses the index.
  New class and View archive remain reachable before the list. When all
  classes are archived, first-class setup still offers the archive.
- A Well initial, name and handle identify a student. Saved observations and
  Last observation have desktop column headings and inline labels on phones.
  `RelativeDay` emphasizes gaps of at least 14 days in semibold petrol.
  One workspace-scoped grouped query supplies activity for active students.
- The class page opens Add student, Paste list or Class settings in a Plate
  above the roster. Switching tools preserves unfinished input. The first
  student form starts open. Preview checks pasted rows before saving and
  editing the list invalidates the preview.
- Manage opens an inline edit form and separate archive and delete actions.
  Unassigned students appear first on the overview. The archive lets the
  teacher restore classes and choose an active class for a returning student.

## Student timeline and report

Files: `components/students/student-timeline-page.tsx`,
`components/students/student-report-page.tsx`,
`components/reports/evidence-report-body.tsx`,
`components/students/student-report-filters.tsx`,
`components/students/student-evidence-filter-fields.tsx`

- Both use an `880px` work area.
- Students and Switch student frame the timeline header. Name, handle, class
  and optional local ID identify the student. Reports & export beside Capture
  discloses the full date span, Print report and Export CSV.
- The unfiltered Evidence heading includes the observation count, follow-ups
  and last observation date. Filters contains up to four frequent tags for
  immediate filtering. The Ink bar pairs search with Filters.
  Type, topic, tags and dates apply explicitly. Unapplied field changes can
  be undone. The applied values and Clear stay with the results.
  Complete timelines apply structured filters in memory. Text searches,
  paginated timelines and reports use workspace-scoped Server Actions.
  The shared filter fields validate dates before submission.
- The Evidence heading shows the matching count and compact Newer/Older paging;
  a filtered timeline with matches adds an outline Print these results button.
  It passes applied filters through a single-use session handoff and opens the
  dedicated report URL. Full paging repeats below the trace. Successful queries
  move focus to the Evidence heading and announce the result count and page.
- Timeline, empty-state, and report Capture actions preserve the active student
  in the Capture URL. The feed validates that value within the current
  workspace, selects the mention in the composer, and focuses the composer; an
  unavailable value falls back to generic Capture with a safe message.
- Evidence is grouped by sticky month labels and uses the open trace with
  evidence type marks as nodes. Dates sit beside notes on wider screens and above them on phones.
  Entries show compact details, uncropped work samples and follow-up.
  As on the Feed, the saved trace itself establishes permanence.
- A student with no history retains the capture-oriented empty state without
  retrieval controls. A filtered trace with no matches instead offers a clear
  action. Print report and Export CSV always cover the full history.
- The ruled report header names the student, class and optional local ID.
  The handle and unfiltered "All dates" label appear on screen. Print places
  "Evidence report" and the preparation date opposite the student. The
  "Filtered to" line lists the applied date range, type, topic, tags ("#a or
  #b"), search text and match count, including for date-only filters.
- The screen-only Filters toggle opens the filter Well with search text,
  shared filter fields, Apply filters and Clear filters. A timeline handoff
  prefills and opens the Well. While edits are unapplied or a handoff is
  pending or failed, a status line appears under the toggle, Print / Save as
  PDF is disabled, and browser print shows only a "This report was not
  printed" notice. A ruled bar offers Organize by (Date by month, Evidence
  type, Topic), the included-entry count and Include all / Include none.
- Summary covers only included entries. Print puts the actual date span and
  validated entry count on one line with photo and follow-up counts when
  present. The dated follow-up list precedes the evidence. When multiple
  follow-ups print, numbers connect them to their entries across groups.
- Each entry appears once in a ruled group, oldest to newest. On screen each
  has a Validated stamp and an Include checkbox. Excluded entries dim. The
  class at capture appears when it differs from the student header. Compact
  counts by type, performance, behavior and tag follow the evidence.
- Print starts with the shared signature and omits controls, excluded entries and empty groups. The date sits
  beside the approved note, supporting details and full work sample. Keep
  group headings with their first entry and avoid splitting entries that fit
  on a page. Browsers with page margin boxes repeat "<Student> · Evidence
  report", "ClassTrace" and "Page N of M" at the foot of each page.

## Landing page

Files: `app/page.tsx`, `components/landing/*`, `components/demo/overview-player.tsx`,
`components/layout/site-footer.tsx`

- The Base header pairs the lockup with Sign in and an Ink invited sign-up.
  Signed-in visitors on the landing and overview pages see Dashboard in the
  header and footer. The invitation band is hidden for these visitors.
  Section links appear from 900px. The overview and public 404 share the header.
- Centered 1280px composition. Georgia headlines use the shared editorial styling.
  The hero pairs a classroom illustration with a play button that starts the
  inline overview directly below it. A second link jumps to How it works.
- Nina’s teacher names `#getting-started` during Capture and reviews the note.
  The sample timeline uses a pressed-state button to narrow five observations
  to three across different math lessons. Keep the examples readable without
  interaction. Explore shows the same three records by student and tag.
  Use current product screens in `public/landing/`, including phone views and
  a linked sample PDF from the printed report.
- Teacher approval, rule-based suggestions and workspace boundaries are visible
  before the FAQ. Native disclosures cover common questions, with privacy and
  beta terms linked alongside. The Ink band explains invitations and sign-in.
- The shared footer includes the responsive lockup, trust, support and access links.

## Overview page

Files: `app/demo/page.tsx`, `components/demo/overview-player.tsx`

- Public `/demo` page linked beside the inline player. Reuses the landing header,
  skip link, and footer; `main` is one petrol band.
- Centered header: Georgia Regular "Meet ClassTrace." and a short summary.
  Keep it centered so it never reads as a shifted copy of the left-aligned
  landing hero. The video frame is sized to keep the whole poster and play
  button above the fold
  (`min(100%, 70rem, max(24rem, (100svh − 20rem) × 16/9))`); very short
  viewports keep a 24rem minimum and scroll instead.
- Both players use the title card (`public/demo/overview-poster.jpg`, also the Open
  Graph image) and a Live Bright play button. The self-hosted MP4 has native
  controls, English WebVTT captions and `preload="none"`. Play scrolls the video
  into view and moves focus to it. Never autoplay on page load.
- Chapters: six real frames from the video (`public/demo/chapters/`) in a
  two/three/six-column grid. Each starts the video at a sentence boundary.
  Descriptions paraphrase the narration; do not add claims the video does not
  make.
- A native `details` transcript matches the narration word for word.
- No call to action beyond the shared header and footer access links.

## Settings and feedback

Files: `app/app/settings/page.tsx`,
`components/settings/help-feedback-form.tsx`

- At `lg`, the `1100px` page pairs the Help and feedback Plate with a
  20rem account and resources column. Smaller screens get section links
  above the stacked content.
- The feedback form uses shared Fields, a resizable description textarea,
  adjacent field errors, a focused full-form alert after failure, and a live
  status after success. Validation and delivery failure preserve teacher-entered
  values; success clears the category, description, and any attached error
  reference while preserving the reply email.
- Attached error references appear in a read-only Well.
- Account details and resources use ruled rows. Sign out explains what
  leaves this device and reports failures. Everywhere it appears, it first
  tries to sync, then always confirms, with a warning that matches what would
  be lost.

## Acknowledgement, recovery, and operator surfaces

Files: `components/auth/access-page.tsx`,
`components/beta-agreement/beta-acknowledgement-flow.tsx`,
`components/errors/unexpected-error-fallback.tsx`,
`components/operator/operator-console.tsx`

- Sign-in and invitation pages share a focused public header, a short
  introduction and the Clerk form or invitation guidance. A loading message
  explains what to do if the form fails to appear. Columns stack on phones.
- The beta acknowledgement shows one numbered step in a Plate with an Ink
  progress header. Its Well checkbox row, explicit error, next-step heading
  focus, and no-partial-persistence behavior remain part of the contract.
- Unexpected-error recovery uses one `760px` Plate with direct copy, a safe
  selectable reference, Retry, and Report this problem. It does not expose
  technical details. Missing pages, classes and students share a centered
  recovery message with links to the relevant destinations.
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

Public trust and support pages use Base, a focused public header, a
`1100px` frame and a narrow article with Ink rules. The numbered index stays
visible on desktop and opens from On this page below the title on mobile.
Page and section headings use Georgia Regular.
Back to top follows the article. Signed-in visitors can return to the
Dashboard from the header or footer. Important notes use a Live Bright semantic
left rule on Live Soft. Action links use shared outline buttons.

## Accessibility and motion contract

- Every route has one semantic `main`. Where a layout provides a skip link, it
  targets `main#main-content`. Navigation is named, active destinations use
  `aria-current`, icon controls have accessible names, focus remains visible,
  and errors are explicit.
- Color never acts alone. Live/saved state has text and node position; validation
  has a check and label; selection has pressed state and shape.
- Targets approach 44px on mobile. Long teacher text and identifiers wrap.
- Mobile sheets, the capture dialog and image dialog manage focus, Escape, backdrop close, and body
  scroll intentionally.
- The global reduced-motion rule shortens all animation and transition duration.
- Printable reports remove app chrome and preserve complete evidence entries.

## Update rule

Implementation is authoritative. Update an existing entry when a reusable
contract changes. Add an entry only for a genuinely new shared component type.
Do not preserve retired palette names, navigation models, brand marks, or
component rules as compatibility guidance.
