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
header or route label. Sign out is in Settings, and the site footer carries the
brand and the trust/support links.

The shared student quick-jump is a labeled combobox over active students in the
current workspace. It matches display name, `@mentionHandle`, and local student
ID, with names that start that way first. Results include class and handle
context, support arrow keys/Enter/Escape and announce how many there are. The
first match is chosen while typing, so Enter opens it.
Results open inline inside the student switcher and over the page elsewhere.

## Surfaces, spacing, and radius

- `.plate`: white, 1px Line border, 16px radius, subtle shadow. Used for
  provisional drafts, filter editors, setup/empty surfaces and roster forms.
- `.well`: sea glass, 1px Line border, 8px radius. Used for fields, expanded
  management, selected-photo details, secondary evidence, and view controls.
- Ordinary controls use 8px radius. Compact panels commonly use 12px. Full
  rounding is established for major calls to action, search, tabs, filter
  values, and circular icon/identity controls.
- App pages use `px-4 sm:px-6 lg:px-8`; Explore, Students and Settings use `py-6 lg:py-10`.
  Capture is slightly tighter at `py-5 sm:py-8 lg:py-10`.
- A student's page and the report use `max-w-[880px]`; Explore and Students use
  `max-w-[1100px]`; desktop Capture and navigation use `max-w-[1240px]`.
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
accessible error copy. Search may opt into full rounding.

### Filter pills

File: `components/ui/filter-pill.tsx`

One row of rounded buttons above what they narrow. A pill fills with Ink while it
is on and its name says what it holds. The row wraps, and scrolls sideways on
phones. Used by Explore, Students, a student's page and the report.

### Confirmation

Inline confirmation uses a rounded panel with a semantic left rule: Well for
ordinary confirmation, Danger Soft for destructive confirmation. Escape cancels
and restores trigger focus. Student archive and deletion focus Cancel first.

## First class and first note

Files: `components/onboarding/class-setup.tsx`,
`components/onboarding/first-notes.tsx`

- `/app/feed` shows setup until there is a student to write about. An Ink panel
  offers the practice class and lists its made-up students. Beside it the teacher
  can name a class and its students in one form. A class that exists but is empty
  asks only who is in it.
- Until something is saved, three example notes about the teacher's own students
  stand where Latest evidence will be. Choosing one writes it in the composer.
  The heading becomes “Now check it” once there is a draft.

## Capture composer

Files: `components/dashboard/quick-capture-card.tsx`,
`components/dashboard/capture-filing.tsx`

- The ink composer contains a labeled white sentence field with sea glass focus,
  18px system sans, 28px leading and a three-line minimum. The mention
  highlighter and textarea share metrics.
- Student inserts a roster mention without replacing existing text. Recent
  students are one tap beside it, and an unmatched name offers “Did you mean”.
  Typed mentions still work. The matched name and class, or the number of
  students, then sits beside Add, which puts another student next to the names.
  Typing `#` suggests existing tags with prefix matches first and allows new tags.
- Camera and library buttons operate hidden file inputs. A local photo preview
  includes privacy guidance, replacement and removal.
- “Files as” appears under the field as the teacher writes, with the type mark
  and the details that will be saved. It is not announced, because it changes
  while typing. “Saves” shows the note when taking out an @ name or a line break
  changed it.
- “Save draft”, in Ink inside the field, and Ctrl/Command+Enter create one draft
  for each student and refocus the composer. With several students it reads “Save
  3 drafts”. An unmatched mention or an unassigned photo can proceed to review.
- “Approve and save” is the full-width marigold button under the filing. It is
  there only for one matched student with nothing left to settle, never for
  several, and has no shortcut.
- Approving clears the composer at once. A toast says it is saving until there
  is an answer, then confirms or offers Review of the draft it became.
- With several students, the line under the field names everyone who gets the
  note. Names that are not side by side, or more than ten, block saving. A photo
  waits for "Use for all" or removal, and asks again when a student it was not
  confirmed for is named.
- What is written stays through navigation, separately for Capture and each
  student, until it is saved, removed or the page is reloaded.
- With a fixed `student`, the heading names them, the picker and `@` suggestions
  go, and any other `@` name blocks saving.

## Student capture dialog

File: `components/students/use-student-capture.tsx`

- A student's page opens the capture card in a dialog and renders it once. It
  stays mounted while closed, so it can focus the note in the same tap.
- It opens at the top of the screen, focuses the note, traps focus, closes from
  Escape, the backdrop or its close button, and returns focus to its opener.
- Saving a draft closes it and shows the shared toast with Review, which opens
  that draft on Capture. Approving closes it too, and the page loads the new
  record once it is saved.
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

- A browser without the code shows the connect form with the drafts on Capture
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
- Settings holds the code's place with dots and shows it only on request, so
  nothing moves. There is no copy button.

## Latest evidence

Files: `components/dashboard/evidence-feed.tsx`,
`components/dashboard/saved-evidence-section.tsx`,
`components/dashboard/saved-evidence-row.tsx`

- At `lg` Capture uses a 1240px two-column layout. The sticky composer and
  draft list occupy two fifths of the available width. Smaller screens stack
  them above Latest evidence within 44rem.
- The 15 latest records are shown without search or paging. “Search all 81” in
  the heading and “See older evidence in Explore” below the list lead on.
- Sticky day headings separate ruled rows with a 36/40px evidence type mark in
  the left gutter, then the linked name, type label and class.
  Each row leads with the approved note and supports details, tags, follow-up
  and an optional photo.
- Rows carry no approval badge. Their place under a saved date and the
  accessible article label establish permanence.
- Work samples are bounded and uncropped beside text from `sm`, below text on
  smaller screens. Photo-only records remain supported.

## Shared evidence presentation

Files: `components/evidence/evidence-record-content.tsx`,
`components/evidence/evidence-classification.tsx`,
`components/evidence/highlighted-text.tsx`,
`components/evidence/use-evidence-deletion.tsx`,
`components/evidence/photo-thumbnail.tsx`

- The teacher-approved Evidence note or legacy summary is the first reading
  target: 15px compact, 16px default, or 17px journal with 1.5–1.55 leading.
- Structured summary appears only where it adds information. Legacy-only copy is
  labeled honestly.
- `EvidenceTypeMark` is a round icon colored by family; `EvidenceClassification`
  adds the visible label. Capture and student page rows place the mark in the gutter
  and the label before the note. Explore shows both above the note. Reports and
  draft review keep the type with the other details. Draft review shows the
  mark beside the type and print omits it.
- The seven saved classifications use stable concept icons. Unknown historical
  strings keep their original text with a neutral tag icon. Records without a
  type use a neutral camera mark in the gutter. Class, topic,
  performance, behavior, and tags use compact system sans text; tags
  are not colored chips. A detail that only repeats a tag is left out.
- Words a search found are marked in the note, names and tags.
- Delete remains visible on touch layouts and may recede until row hover/focus
  at desktop. The question “Delete this observation for good?” opens in Danger
  Soft under the record. Latest evidence and the student's page share it.
- Follow-up is 13px supporting copy with a marigold left rule and live label.
- Default photos are 96/112px rounded thumbnails with cover cropping; work samples on Capture and
  a student's page use bounded, proportion-preserving `object-contain` previews.
- Expansion uses an Ink 90% backdrop, contained image, 44px close control,
  Escape/backdrop close, scroll lock, and trigger-focus restoration.
- Printed photos show the full image without interactive affordances.

Reuse this component set in every authenticated read surface.

## Explore

Files: `components/explore/explore-evidence-page.tsx`,
`components/explore/explore-filters.tsx`,
`components/explore/explore-results.tsx`,
`components/explore/suggest-filters.ts`,
`components/explore/use-evidence-search.ts`,
`components/explore/explore-report-view.tsx`

- The `1100px` page has a heading and Print report, then one large search box and
  one row of filter pills: Student, Date, Type, Topic, Tags, Class, Follow-up and
  Photo. Student and Class are left out when there is only one to choose.
- The search looks for every typed word in the note, filing, student and class.
  Under it, up to a few suggestions turn what is being typed into a filter.
- A pill opens its choices in a panel, with a find box once the list is long.
  Ticking one applies it at once. Two or more tags can match all or any. Follow-up
  and Photo switch on and off directly. An invalid date range says so and waits.
- Clear all sits on the results line while anything is narrowed. Results dim while
  newer ones load. A failure keeps the last results and offers Try again.
- The counted Evidence and By student buttons sit above the results. Records align
  name and class, note and photo, and date on desktop. On phones the note follows
  the name and date. Alphabetical student rows expand via the matching record
  count to show supporting evidence. When a student has moved
  classes, distinguish the class recorded at capture from the current class.
- Print report is disabled while a search is running or nothing matches. It opens
  the shared report in place, with no URL change, and Back to results refocuses
  Print report.

Keep the records central. Avoid metric cards, charts, generated summaries,
and database-filter jargon.

## Students and roster

Files: `app/app/roster/page.tsx`,
`components/roster/students-overview.tsx`,
`components/roster/new-class.tsx`,
`components/roster/class-heading.tsx`,
`components/roster/class-roster-manager.tsx`,
`components/roster/add-students-form.tsx`,
`components/roster/student-names-field.tsx`,
`components/roster/roster-student-row.tsx`

- The `1100px` overview opens with how many students there are and how many have no
  note from the last two weeks. One action lists the longest gaps first. A search
  and class pills narrow the list, which is grouped by class.
- Each linked row has a Well initial, the name, the last thing saved, when that
  was and how many records there are. Gaps of at least 14 days are semibold
  petrol. One workspace-scoped grouped query supplies this.
- New class opens in place. With every class archived, first-class setup still
  offers the archive.
- A class page's heading holds Rename, which edits the name where it stands, and
  Archive class. One “Add students” box takes one name or a pasted list and
  reports any line it can't use without losing the rest.
- Manage opens an inline edit form and separate archive and delete actions.
  Unassigned students appear first on the overview. The archive lets the
  teacher restore classes and choose an active class for a returning student.

## Student page

File: `components/students/student-timeline-page.tsx`

- An `880px` page. Students and Switch student frame the header. Name, class,
  handle and optional local ID identify the student, with “Print or export” beside
  the marigold Capture for that student.
- From four records on, the Explore search box and pills appear. Follow-up and the
  five most used tags come first, each with how many records it holds. More tags
  has the rest. “11 of 17 observations” and Clear all stay with the results.
- Evidence is grouped by sticky month labels and uses the open trace with
  evidence type marks as nodes. Date and weekday sit beside notes on wider screens
  and above them on phones. Entries show compact details, uncropped work samples,
  follow-up and Delete.
- A student with no history has one Capture action and no search.

## Evidence report

Files: `components/reports/evidence-report.tsx`,
`components/students/student-report-page.tsx`,
`components/explore/explore-report-view.tsx`

- The screen shows the white `880px` sheet that will print. A student's report and
  Explore's report share it.
- A sticky bar holds the way back, how many “teacher-approved entries” will
  print, how many are left out, and “Print or save as PDF”. Under it a student's
  report has the same filters as the student's page, carried over from there, and
  “Export all 17 as CSV”, which always covers everything.
- Group by offers Date, Type and Topic, and Student first in Explore. Each entry
  has a tick; an unticked one fades and does not print. Untick all and Tick all
  cover the whole report.
- While a search is running, or after it fails, Print is disabled and browser
  print shows only a notice.
- The sheet has the signature, the student or “Evidence report”, class, handle and
  local ID, the preparation date and the question in words. Summary covers only
  ticked entries: date span, entry, photo and follow-up counts, and the dated
  follow-up list. Numbers connect several follow-ups to their entries.
- Each entry appears once in a ruled group, oldest to newest. The class at capture
  appears when it differs from the header. Explore's entries always name their
  student. Compact counts by type, performance, behavior and tag follow.
- Over 300 entries, the sheet says it holds the first 300 and to choose dates.
- Print omits controls, unticked entries and empty groups. Keep group headings with
  their first entry and avoid splitting entries that fit on a page. Browsers with
  page margin boxes repeat the report name and “Page N of M” at the foot.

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
`components/settings/settings-account-header.tsx`,
`components/settings/draft-code-settings.tsx`,
`components/settings/help-feedback-form.tsx`

- The heading shares its row with who is signed in and Sign out. Below, ruled
  sections put the name on the left and what to do on the right at `lg`: Draft
  code, Your data, Help and feedback. Anything new joins one of these.
- Your data pairs Download everything with the deletion request page. The warning
  that the file is not encrypted describes the button.
- Help asks “What is this about?” with four choices. Choosing one opens the form
  with a question that fits, a resizable description and the reply email. Errors
  sit beside their fields, a full-form alert takes focus after failure, and a live
  status follows success. Failure preserves what was typed.
- An attached error reference is named in a sentence above the reply email.
- Everywhere Sign out appears, it first tries to sync, then always confirms, with
  a warning that matches what would be lost.

## Acknowledgement, recovery, and operator surfaces

Files: `components/auth/access-page.tsx`,
`components/beta-agreement/beta-acknowledgement-flow.tsx`,
`components/errors/unexpected-error-fallback.tsx`,
`components/operator/operator-console.tsx`

- Sign-in and invitation pages share a focused public header, a short
  introduction and the Clerk form or invitation guidance. A loading message
  explains what to do if the form fails to appear. Columns stack on phones.
- The beta acknowledgement lists all six statements on one page, each with its own
  checkbox, and counts how many are checked. Submitting early marks the unchecked ones
  and moves focus to the message. Nothing is stored until all six are agreed.
- `components/layout/page-loading.tsx` holds a page's shape while it loads, under
  its real title when the route alone decides it. Capture holds the composer's
  place instead.
- Unexpected-error recovery says to try again and to check before repeating a save,
  with Try again, Report this problem and a selectable reference. It does not
  expose technical details. Missing pages, classes and students share a centered
  recovery message with links to the relevant destinations, inside the app.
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
- Color never acts alone. Live/saved state has text and node position; selection
  has pressed state and shape.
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
