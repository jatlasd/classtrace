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
- The landing page has its own two self-hosted faces, Dela Gothic One for
  headlines and Familjen Grotesk for the rest. They stay there.

## Layout and responsive shell

Authenticated teacher-workspace routes under `/app` share a sticky top header
on every viewport. The shell is not sidebar-based. Sign-in, beta
acknowledgement, and operator routes use their own focused layouts.

- At `lg`, the brand lockup sits at the left followed directly by the four
  text-led destinations (15px semibold pills); the student quick-jump and Sign
  out sit at the right. The active destination uses foreground text on a Well
  pill. A hairline Line rule separates the header from the page.
- Below `lg`, the top-right menu opens a rounded bottom sheet containing the
  four primary destinations, the student quick-jump, trust/support links, and
  Sign out. Capture remains the first, directly reachable destination.
- Primary order is Capture, Explore, Students, Settings. Student timelines and
  reports keep Students active without becoming global destinations.
- The shell header is 56px on mobile and 64px at desktop, plus its 1px rule.
  It must not use `backdrop-filter`: the mobile sheet is a fixed descendant. The menu and other
  modal surfaces account for safe areas without reserving permanent workspace
  space.

Content widths are intentionally focused:

- Capture/feed: `1240px` at desktop, `44rem` when stacked.
- Student timeline and report: `880px`.
- Explore, Students and Settings: `1100px`.
- App header: `1240px`. The landing page fills the viewport.

Route padding is generally 16px on mobile, 24px at `sm`, and 32px at `lg`.
Authenticated sections typically use 24–40px vertical page padding. Mobile content stacks; controls
wrap and retain reachable actions rather than creating horizontal scroll.

## Surfaces, elevation, and shape

The redesign uses three related layers:

- **Page ground:** Base, usually open and unbordered.
- **Plate:** white, 1px Line border, 16px radius, and a very light palette-tinted
  shadow. Use for provisional draft/review containers,
  filter editors, empty/setup surfaces and expanded roster forms.
- **Well:** sea glass, 1px Line border, 8px radius. Use inside plates or open
  pages for controls and secondary grouping.

`shadow-lift` is stronger and reserved for overlays, suggestion menus, the
mobile sheet and the overview video. Do not stack lifted plates or make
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

### Capture and provisional review

The Feed separates work in progress from the saved record. At desktop, the
composer and pending drafts stay together beside Saved evidence. On phones,
they come first and the saved day headings offer a shortcut back to capture.

“What happened?” heads an ink panel with a white writing area, a sea glass focus
ring and a marigold Capture action. A teacher can type an `@handle` or insert it
from the roster before or after writing. The camera and library remain
available without entering text. Capturing clears the field for the next
observation and adds a temporary draft to the visible, bounded list.

Review opens directly on one draft. A desktop list and previous/next controls
support switching without losing edits. Phones use the same controls in a
bottom sheet. Student identity, class and handle anchor the record. The date
and exact Evidence note precede the suggested filing. Missing student matches
come first. Detailed editing is optional when a record is ready.

“Approve and save” commits one record. Confirmation links to the student's
trace. Review advances to the next draft or returns to the empty composer.

### Saved evidence trace

The Feed groups saved records under sticky calendar-day headings. An evidence
type mark, linked student name, type, class, approved note, compact details and
optional work sample form one ruled row. The student timeline keeps the line
and uses the type marks as its nodes. Both surfaces omit repeated Validated badges. Printed reports mark
the validated entry count once near the student name and date span.

### Explore

Explore opens on saved evidence. A single Ink bar gives direct access to
Student, Date, Tags, Class, Evidence type, Topic, and Photo. On smaller screens,
More reveals the last four in a second row. Sea glass marks the open category.
A dot marks each category with a selection.

One editor opens at a time. A plain-language preview sits beside it on desktop
and below it on mobile. Closing keeps unfinished changes. Undo changes restores
the applied filters. Only Show results or Update results runs the draft.

Evidence and By student each carry their full matching count. A petrol rule
marks the current view. Applied filters sit directly above the records and
reopen their category. Align identity, note, and date for scanning on wide
screens. On phones, put identity and date above the note. Expand a student's
count to read supporting records in place. Print report uses the applied
question and the shared student report layout.

### Students and student trace

Students groups linked rows by class. The class index stays in reach on desktop
and opens from Jump to class on smaller screens. Each row shows identity,
observation count and last observation date. Semibold petrol dates mark a gap of
at least two weeks. New class and View archive sit with the class index.

Inside a class, an Ink bar opens Add student, Paste list or Class settings
above the roster. Manage opens an inline edit form. Archive and permanent
deletion have separate confirmations. Archived students and classes share an
archive destination.

A student page is a focused 880px trace. Students and Switch student sit above
the name and marigold Capture action. Reports & export opens the date span and
full-history print and CSV actions. The Ink search bar opens optional filters,
including frequent tags. Applied values appear with the results.
Search and filter state stays out of the URL. Month headings and type marks
anchor the saved notes and work samples.

The printable report opens with the signature, title, date span and dated follow-ups.
Use ruled rows with dates beside the teacher’s notes, followed by compact
category counts. Remove app chrome and interactive trace decoration.

### Landing page

"Elephants never forget. Teachers get interrupted." The brand mark comes to
life as one paper elephant with a teacher's notes printed on its side. The page
is one story, about one small observation that would otherwise have been lost:

- A teacher notices something about Nina. Interruptions bury it until three
  words are left, and the elephant clears the pile too late to save the rest.
- The visitor gets the moment back, writes it down, checks how it was filed and
  approves it. The elephant takes the note only then, and wears it word for word.
- Up close, the notes around it show the other kinds of evidence a teacher keeps.
- Three weeks go by along Nina's timeline. Each note the elephant passes turns
  orange, so orange already means "remembered" when somebody asks about her.
- The question is answered by a search, one filter at a time, and the elephant
  hands over the printed report. The visitor's note is its first line.
- It nods or shakes its head at the FAQ, then leaves.

The observation stays ordinary. Its weight comes from what is around it three
weeks later, and the page never points that out before then.

A visitor who saved nothing, or left the tag off, finds a strip torn out of the
report where the note would be, with the same three words in it. One button puts
it back from there and says that real life has no such button. Nothing else on the
page scolds them, and everything else still works.

The app is explained inside that story, never in a separate mode, overlay or
zoomed-in view of the elephant. Its board and report are drawn in the landing's
own colours and type with the product's real words, dates and steps.

Keep the elephant the only spectacle. It moves because the visitor scrolled,
pointed, approved or asked. Around it, use flat colour, heavy type and short,
funny, truthful copy. The joke is always the classroom, never a student.

Each section stands on one solid ground from `landing.css`: sun `#ff931e`, sky
`#a9d3f2`, glass `#bfe6d5`, butter `#ffdc7d`, petrol `#073f40` and blush
`#ffb3a0`, with paper `#fff9ec` for controls and the footer. These colours, the
elephant and the landing type do not appear in the signed-in product.

The visitor's note runs through the real filing rules in the browser. It is
never sent or stored. Later scenes answer what the visitor did, and changing the
note after approval makes it a draft again everywhere. The page never says what
the notes add up to, because the visitor may have written anything and the
teacher decides. Use fictional demo students.

Explain teacher approval and privacy before the FAQ. Signed-in teachers get a
Dashboard link in the header and footer on the landing, overview and public
information pages.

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
- The mobile sheet traps focus, closes from Escape/backdrop, restores trigger
  focus, and locks background scroll.
- Motion is limited to state communication: focused surface changes, the
  mobile-sheet entrance and compact icon rotation.
  The global reduced-motion rule collapses animation and transition duration.
- The landing page is the exception. Its elephant moves, a visible button pauses
  it, and reduced motion replaces it with still pictures and opens every pinned
  scene into an ordinary column.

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
- No em dashes in product copy or page titles. Use a period or comma; titles
  use `Page | ClassTrace`.
- No broad `transition-all`; animate only properties that communicate state.
- No one-off button, field, evidence, brand, or confirmation language when the
  shared implementation already covers the need.
- Do not turn marigold into decoration or make a saved record look provisional.
