---
name: ClassTrace
description: A warm, sentence-first evidence trace for teacher-reviewed student observations.
colors:
  base: "#fff9ec"
  plate: "#ffffff"
  well: "#c5e7d8"
  line: "rgb(7 63 64 / 0.14)"
  line-strong: "rgb(7 63 64 / 0.30)"
  ink: "#073f40"
  ink-muted: "#325959"
  ink-faint: "#406362"
  live: "{colors.ink}"
  live-bright: "#ff931e"
  live-ink: "{colors.ink}"
  live-soft: "color-mix(in srgb, #c5e7d8 55%, white)"
  behavior: "#74402a"
  behavior-soft: "#e8bfa8"
  support: "#55500a"
  support-soft: "#e9e29a"
  contact: "#173f70"
  contact-soft: "#a9c8ea"
  danger: "#b4123f"
  danger-soft: "#ffe4ec"
typography:
  family: "Segoe UI, system-ui, sans-serif"
  editorial:
    family: "Georgia, Times New Roman, serif"
    fontWeight: 400
    letterSpacing: "-0.04em"
  body:
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontSize: "0.8125rem"
    fontWeight: 600
    lineHeight: "1.125rem"
rounded:
  xs: "4px"
  sm: "6px"
  md: "8px"
  lg: "12px"
  xl: "16px"
  full: "9999px"
spacing:
  xs: "0.25rem"
  sm: "0.5rem"
  md: "0.75rem"
  lg: "1rem"
  xl: "1.25rem"
  2xl: "1.5rem"
components:
  plate:
    backgroundColor: "{colors.plate}"
    borderColor: "{colors.line}"
    rounded: "{rounded.xl}"
    shadow: "0 1px 2px rgb(7 63 64 / 0.04), 0 8px 24px -16px rgb(7 63 64 / 0.16)"
  well:
    backgroundColor: "{colors.well}"
    borderColor: "{colors.line}"
    rounded: "{rounded.md}"
  button-live:
    backgroundColor: "{colors.live-bright}"
    textColor: "{colors.live-ink}"
    rounded: "{rounded.md}"
    height: "2.75rem mobile / 2.5rem desktop"
  button-solid:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.base}"
    rounded: "{rounded.md}"
  field:
    backgroundColor: "{colors.plate}"
    borderColor: "{colors.line-strong}"
    rounded: "{rounded.md}"
    height: "2.75rem mobile / 2.5rem desktop"
  brand-mark:
    mainColor: "{colors.ink}"
    artwork: "public/brand/mark.svg"
    shape: "elephant with a bookmark cutout"
---

# Design system: ClassTrace

## Source of truth

The ClassTrace identity guide defines the artwork, color and typography.
Use the supplied files in `public/brand/`, the semantic tokens in
`app/globals.css` and the shared components in `context/ui-registry.md`.

## Visual language

The elephant stands for memory. Its bookmark gives a teacher a way back to a
specific observation. Lead with what the student did, the support they needed
and the teacher's own approved words. Keep capture quick, review explicit and
saved evidence easy to find.

## Color and state

- Petrol (`--fg`, #073F40) carries the mark, primary text, rules and strong
  surfaces. Use quieter petrol tones for supporting copy and metadata.
- Paper (`--base`, #FFF9EC) and white (`--plate`) are reading surfaces.
- Sea glass (`--well`, #C5E7D8) groups related details and selected options.
  A lighter tint (`--live-soft`) supports mentions and changed fields.
- Marigold (`--live-bright`, #FF931E) draws attention to one action or
  outstanding item. Use petrol text on it. Keep secondary actions quiet.
- Danger (`--danger`, `--danger-soft`) is reserved for errors and deletion.
- Clay (`--behavior`), olive (`--support`) and blue (`--contact`) identify
  evidence type only. Do not use them for state, actions, tags or decoration.

### Evidence type color

A teacher should know what kind of evidence a record holds before reading it.
Color marks a family of related types. The icon and visible label give the
exact type, so color is never the only cue.

| Family | Types | Mark |
|---|---|---|
| Classwork | Academic check-in | Petrol on sea glass |
| Measured | Assessment observation, Progress monitoring | Paper on petrol |
| Behavior | Behavior observation | Clay |
| Support | Accommodation log | Olive |
| Contact | Communication log | Blue |
| Neutral | General observation, unknown historical types, no type | Outline |

Keep General observation plain so specific types stand out around it. Behavior
is a muted clay, distinct from Danger and marigold, because the record may be
positive and is never an alert. Place type marks and labels on paper or white,
never on sea glass. New types join an existing family before adding a color.

Identify provisional work with explicit labels, counts and position. Keep the
saved trace in petrol. Teacher approval is the boundary between the two.

## Typography

- Use Georgia Regular for editorial headlines, page titles and report titles.
  `font-editorial` uses −0.04em tracking.
- Use Segoe UI or the system sans serif for controls, labels, names in lists,
  evidence, body copy and compact metadata. `font-display` tightens the
  tracking of operational headings. `font-mono` uses the same sans serif.
- Body text is usually 15–17px with 1.5–1.6 leading. The `label` utility
  sets 13px semibold text on an 18px line.

## Layout and responsive shell

Authenticated teacher-workspace routes under `/app` share a sticky top header on
desktop and a fixed bottom tab bar below `lg`. The shell is not sidebar-based. Sign-in, beta
acknowledgement, and operator routes use their own focused layouts.

- At `lg`, the brand lockup sits at the left followed directly by the four
  text-led destinations (15px semibold pills); the student quick-jump and Sign
  out sit at the right. The active destination uses foreground text on a Well
  pill. A hairline Line rule separates the header from the page.
- Below `lg`, the tab bar shows the four destinations as an icon over a 12px
  label. The active icon sits on a Well pill, and Capture carries a petrol count
  of waiting drafts. There is no top header, so page content starts at the top.
- Primary order is Capture, Explore, Students, Settings. Student timelines and
  reports keep Students active without becoming global destinations.
- The desktop header is 64px and the tab bar 56px, each plus a 1px rule. The
  shell wrapper must not use `backdrop-filter`: the tab bar is a fixed
  descendant. `--app-tab-bar` is the height it covers, including the safe area,
  and is zero at `lg`. Pad and offset with it instead of repeating the height.

Content widths are intentionally focused:

- Capture: `1240px` at desktop, `44rem` when stacked.
- A student's page and the report: `880px`.
- Explore, Students and Settings: `1100px`.
- App header: `1240px`. Landing compositions: `1280px`.

Route padding is generally 16px on mobile, 24px at `sm`, and 32px at `lg`.
Authenticated sections typically use 24–40px vertical page padding. Landing
sections use 40–64px on phones and 80–112px at `lg`. Mobile content stacks; controls
wrap and retain reachable actions rather than creating horizontal scroll. A row
of filter pills is the one exception and scrolls sideways on phones.

## Surfaces, elevation, and shape

The redesign uses three related layers:

- **Page ground:** Base, usually open and unbordered.
- **Plate:** white, 1px Line border, 16px radius, and a very light palette-tinted
  shadow. Use for provisional draft/review containers, filter choices,
  empty/setup surfaces, roster forms and the report sheet.
- **Well:** sea glass, 1px Line border, 8px radius. Use inside plates or open
  pages for controls and secondary grouping.

`shadow-lift` is stronger and reserved for overlays, suggestion menus, mobile
sheets and landing page screenshots. Do not stack lifted plates or make
every list row float.

Saved evidence uses an open trace. Provisional work uses plates. Students and
class management share divided rows with initials, names and handles.

Radii are 8px for ordinary controls, 12px for compact message/media panels, and
16px for plates. Full rounding is intentionally used for high-emphasis actions,
navigation/tab controls, search, compact filter values, circular marks, and
small state controls. Avoid arbitrary radii outside the token scale.

Semantic left rules are part of the system for follow-up, danger, unresolved
work, and live provisional emphasis. They must communicate state, never serve
as random decoration.

## Brand lockup

Use `BrandLockup` for the supplied petrol signature. Its lettering is drawn
as paths. Keep the signature at least 144px wide, leave half the elephant’s
height clear on each side, and use the symbol alone on narrow screens. Use
the paper reverse artwork on petrol, including in the overview video.
The 16px and 32px icons use the heavier trunk and wider bookmark. Use the
standard app artwork from 48px up.

## Core interactions

### First class and first note

A new teacher goes from the beta agreement to a first saved note without leaving
Capture. Setup stands in its place: a practice class of made-up students in one
press, or their own class and names in one form. Then three example notes about
those students wait where saved evidence will be.

### Capture and provisional review

Capture separates work in progress from the saved record. At desktop, the
composer and pending drafts stay together beside Latest evidence. On phones,
they come first and the Capture tab returns to them.

“What happened?” heads an ink panel with a white writing area and a sea glass
focus ring. A teacher can type an `@handle`, tap a recent student or
insert one from the roster before or after writing. The camera and library
remain available without entering text. Under the field, “Files as” shows how the
note reads as it is written, so the teacher sees what ClassTrace will do before
pressing anything. Save draft clears the field for the next
observation and adds a draft to the visible, bounded list. The draft and its
photo are ready on the teacher's other devices when they turn to them. Each
browser asks for the draft code once, beside the drafts it opens, and never
before a teacher can capture.

When a draft isn't needed, a marigold “Approve and save” sits under the filing it
approves. It appears only when the student and filing are settled and in view, and
has no shortcut, because it makes a permanent record. If the filing is wrong,
Save draft leads to the review where it can
be corrected; the composer never becomes a second review form.

A student's page opens the same panel in a dialog, headed “What
happened with Caleb?”. The student is fixed, so no `@handle` is needed. It opens
at the top of the screen so a phone keyboard leaves its buttons visible. Saving
returns to the same place with a short confirmation that offers Review.

Review opens directly on one draft. A desktop list and previous/next controls
support switching without losing edits. Phones use the same controls in a
bottom sheet. Review shows the record about to be saved, not a form. Student
identity, class and handle anchor it, then the exact Evidence note, then “Filed
as”: one ruled row for each value ClassTrace read, with the words from the note
that led to it. A weaker match says “Best guess from”. Unused fields wait in a
single line of add buttons.

Every value is corrected where it is shown, one at a time. A corrected row says
what it replaced and offers Undo. Editing the note never changes its filing
silently; when the new wording reads differently, the teacher chooses whether
to use that reading. A missing student match comes first and offers the closest
roster handles.

Work from another device appears in place and says so. When two devices change
a draft at once, both versions stay in the list and each says so. When a draft
ends on one device while another has different work, that decision replaces the
review until the teacher makes it. Say when work is only on this device; for
synced work, the line above the list is enough.

“Approve and save” commits one record and stays in one place at the bottom of
the review. While something is unsettled, the same button names that step and
goes to it. Confirmation links to the student's trace in the header without
moving the record below it. Review advances to the next draft or returns to the
empty composer.

### Saved evidence trace

Latest evidence groups saved records under sticky calendar-day headings. An evidence
type mark, linked student name, type, class, approved note, compact details and
optional work sample form one ruled row. A student's page keeps the line
and uses the type marks as its nodes. Neither repeats an approval badge. Reports
give the number of teacher-approved entries once.

### Explore

Explore is one search box over everything saved, with one row of filters under
it. Typing looks through notes, students, classes, topics and tags, offers a
filter for what is being typed, and marks the words it found. A filter applies the
moment it is chosen. There is no apply button, preview or hidden panel, so what is
on screen always answers what is asked.

Evidence and By student each carry their full matching count. A petrol rule
marks the current view. Align identity, note, and date for scanning on wide
screens. On phones, put identity and date above the note. Expand a student's
count to read supporting records in place.

### Students and a student's page

Students answers who a teacher hasn't written about lately. It opens with that
number and shows the last thing saved about each student. Semibold petrol dates
mark a gap of at least two weeks. Classes are filters, not a sidebar.

Inside a class, the heading holds Rename and Archive class, and one box adds one
name or twenty. Manage opens an inline edit form. Archive and permanent
deletion have separate confirmations. Archived students and classes share an
archive destination.

A student's page is a focused 880px trace. Students and Switch student sit above
the name and marigold Capture action, which opens in place. It uses the same search
and filters as Explore, led by the student's own most used tags with their counts.
They appear once there is enough to look through. Month headings and type marks
anchor the saved notes and work samples.

### Report

The report on screen is the sheet that prints, with a tick beside each entry to
leave it out. It opens with the signature, title, date span and dated follow-ups.
Use ruled rows with dates beside the teacher’s notes, followed by compact
category counts. Print removes the ticks, filters and app chrome.

### Settings

Ruled sections name what each is for on the left and hold what to do on the
right. The draft code comes first and keeps its place whether hidden or shown.
Forms open only once the teacher says what they need.

### Landing page

The home page pairs a classroom illustration with an observation about one
student. Use the shared editorial headlines and system sans copy throughout
the page, the overview, and the sample report.

The Base opening leads to a click-to-play classroom story on Well. Keep
Capture and Review visible together. Follow a teacher’s own tag through the
same student’s interactive sample timeline on Ink, Explore and a printable
report. Show how the teacher can follow one skill across different lessons. Use
screenshots from the current application with fictional demo students.
Explain teacher approval and privacy before the FAQ. Signed-out visitors see
the Ink sign-in band. Signed-in teachers get a Dashboard link in the header and
footer on the landing, overview and public information pages.

## Shared controls and evidence content

- Default shared buttons are marigold with petrol text. `solid` is petrol with paper text.
  Outline, secondary Well, ghost, destructive, and underlined link variants are
  visually subordinate or semantic alternatives.
- Shared buttons are 44px high on mobile and 40px at desktop by default. The
  component radius is 8px; callers intentionally opt into full rounding for
  major calls to action and compact navigation/filter affordances.
- Fields are white with a stronger line, 8px radius, 44px mobile / 40px desktop
  height, and a petrol border plus four-pixel Live Soft focus halo.
- Every field has a persistent accessible label. Placeholder copy is only a
  hint. Invalid fields pair Danger styling with adjacent error text.
- Evidence notes use primary ink and comfortable leading. Evidence type
  leads the record on screen: a round mark at a fixed left position and its
  label before the note. Unknown historical strings use a neutral tag icon and
  retain their text. Reports keep the type with the details below the note and
  print it as text. Tags and other structured details are compact text, not colorful chips.
  Follow-up uses a marigold semantic left rule.
- Photos are rounded Well-backed thumbnails or bounded uncropped work samples.
  Expansion opens an ink backdrop, traps focus at the close action, supports
  Escape/backdrop close, and returns focus to the thumbnail.

## Accessibility and motion

- Maintain WCAG AA contrast for text and interactive states.
- Preserve visible keyboard focus, one semantic `main`, named navigation
  landmarks, and `aria-current` for active navigation. Where a layout provides
  a skip link, it targets `main#main-content`.
- Color is never the only cue for live/saved, selected, invalid, archived, or
  destructive state.
- Mobile targets approach 44×44px. Long teacher text, names, handles, tags, and
  identifiers wrap or truncate intentionally without hiding controls.
- Dialogs and sheets trap focus, close from Escape/backdrop, restore trigger
  focus, and lock background scroll.
- Motion is limited to state communication: focused surface changes and compact
  icon rotation.
  The global reduced-motion rule collapses animation and transition duration.

## Anti-slop constraints

- No enterprise dashboard chrome, fake metrics, ornamental school imagery, or
  invented future-feature controls.
- No gradient text, glass panels, downloaded textures, noise filters, arbitrary
  blobs, scrapbook styling, tape, sticky notes, doodles, or handwritten type.
- No rainbow tags, competing accent palette beyond the evidence type families, giant soft shadows, or stacks of
  nested floating cards.
- No eyebrows: no small label, pill, or kicker above a heading. Put the context
  in the heading or the body text. Status badges that mark real state (such as
  Pending approval) are not eyebrows.
- No em dashes in product copy or page titles, and no middle dots between details.
  Use a period, a comma or spacing; titles use `Page | ClassTrace`.
- No broad `transition-all`; animate only properties that communicate state.
- No one-off button, field, evidence, brand, or confirmation language when the
  shared implementation already covers the need.
- Do not turn marigold into decoration or make a saved record look provisional.
