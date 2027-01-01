# UI context

## Authority and experience goal

Follow the ClassTrace identity guide and `DESIGN.md` for artwork, color and
type. Inspect `app/globals.css`, the relevant route and its shared components
for the implementation.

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

- Set editorial headlines and report titles in Georgia Regular. Use Segoe UI
  or the system sans serif for evidence, controls, labels and metadata.
- Read on paper or white. Use petrol for the mark, text and rules, and sea
  glass to group related details.
- Reserve marigold for one point of attention with petrol text. Identify
  drafts, changed filters and saved records with words and shape as well.
- Reserve Danger for invalid and destructive states.
- Use a fine line and evidence type marks for the saved trace. Latest evidence uses
  ruled day groups with the same marks.
- Color evidence types only by the families in `DESIGN.md`, always with the
  icon and label.
- Plates use a 16px radius and subtle shadow; Wells and ordinary controls use an
  8px radius. Full rounding is established for calls to action, navigation,
  filters, search, compact state, and circular identity marks.
- Semantic left rules are allowed for provisional, follow-up, unresolved, and
  danger states. Do not use them as decoration.
- Use semantic tokens and shared utilities from `app/globals.css`; do not build
  a second palette or surface system in components.

Use the supplied signature at 144px or wider and the elephant alone on
narrow screens. Leave half the elephant’s height clear around the artwork.
Keep the logo link named in both layouts.

## App shell and hierarchy

- Authenticated teacher-workspace routes under `/app` use a sticky top header at
  `lg`, a fixed bottom tab bar below it, and one `main#main-content`. There is no desktop sidebar or
  fixed route-header rail. Sign-in, beta acknowledgement, and operator routes
  use their own focused layouts.
- At `lg`, Capture, Explore, Students, and Settings follow the brand as
  text-led top navigation; the active destination sits on a Well pill, and a
  compact active-student quick-jump sits beside Sign out.
- Below `lg`, the tab bar keeps the same four destinations one tap away and
  shows how many drafts are waiting. There is no top header or menu: each page
  names itself. Students has its own search. Settings holds Sign out beside the
  account, then the draft code.
- Tapping the open page's tab returns to its top.
- Capture remains the first destination and the visual center of the product.
  Student timelines and reports activate Students without joining global nav.
- Do not add fake search, notification, analytics, review, reporting, or admin
  navigation.

## Core composition

- Setup comes before Capture and stands in its place: one practice class or the
  teacher's own, then a first note. Never send a new teacher to another page to
  get started.
- Capture supports writing a sentence or attaching one photo before choosing a
  student. A roster picker and typed `@student` mentions use the same resolution
  rules. The teacher can add `#tags` while writing.
- On a student's own pages, Capture opens in place with that student fixed. It
  never sends the teacher to Capture, asks for an `@` name, or loses what was
  typed when it closes. Reviewing the new draft is offered, not required.
- The composer shows how a note will be filed while it is written. Approving from
  there is for one matched student and sits under that filing, as the marigold
  action. Save draft is always available beside the note. A failed save becomes a
  draft; it never asks the teacher to write the note again.
- Keep pending work visible beside saved evidence on desktop and above it on
  phones. Bound the draft list so a long queue does not bury retrieval.
- Each draft opens directly to review. Prioritize student matching when needed,
  then the exact Evidence note, then the filing and date. Show why each value
  was read from the note and let the teacher correct it in place. Do not add a
  separate edit mode. One Save changes action covers every field. Unsaved
  changes wait on the device through closing review, switching drafts and a
  reload; only Cancel discards them. Only saved changes reach another device.
  Require separate approval for every record.
- Never change a value the teacher corrected, or refile an edited note, without
  the teacher choosing it.
- Never allow approval while the student is being changed.
- Never drop or combine work when two devices change a draft. Keep both.
- Name the device state only when it matters: work that has not left this
  device, a photo that has not arrived, or a change that arrived from another
  one.
- Ask for the draft code once per browser and never as a condition for
  capturing, reviewing or approving. Say what it does in the teacher's terms;
  do not mention keys or ciphertext.
- Do not say “all your devices” about sync. A browser without the code has no
  synced drafts. “Synced” is enough.
- Teacher validation is the transition from provisional to saved.
  Never make a deterministic interpretation look permanently saved.
- Successful approval states that the record was saved to the student's trace
  and links directly to that trace, in the review header while drafts remain
  and in a transient toast after the last one.
- Saved evidence appears in an open chronological trace rather than repeated
  cards. Evidence type is recognizable before reading and the note is the
  largest text; identity, date, class, structured details, photo, follow-up,
  and actions support scanning.
- Explore, a student's page and the report share one search box and one row of
  filters. They apply as the teacher types or chooses; there is no apply step. A
  filter that is on says what it holds and can be taken off where it is.
- Students opens with who has gone without a note, then shows the last thing saved
  about each student. Classes are filters. A class page has one box for adding
  one name or many, and renaming happens in the heading. The archive holds both
  student and class restoration.
- A student's page puts identity and Capture first, then what was saved. Its
  filters carry into the report.
- The report on screen is the page that prints. Anything can be unticked to leave
  it out.

Use Plates for active work, Wells for secondary controls, traces for
chronological evidence and divided rows for student lists.

## Forms and state

- Every field has a visible label; placeholders are hints only.
- Invalid controls use `aria-invalid` when the error belongs to that control.
- Dynamic error summaries use a live region and receive focus when the teacher
  must act on them.
- Pending buttons use a real ellipsis (`…`) and name the pending action.
- Search text and filters apply at once, stay out of the URL and are kept in page
  memory until a reload or sign-out. Results dim while newer ones load, and the
  count is announced.
- Destructive actions state permanence, require confirmation, and restore a
  predictable focus position on cancel.
- Empty states explain the next useful action without marketing language.
- A page keeps its title and shape while it loads.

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
- Mobile layouts stack and controls wrap. The shell pads for the tab bar, and
  anything else fixed to the bottom sits above it. Roster actions never depend
  on hover.
- Printable reports remove app chrome and avoid splitting an evidence entry.
- All animation and transition behavior respects `prefers-reduced-motion`.

## Voice

Use direct teacher language: Capture, Explore, What happened?, Save draft,
Approve and save, Evidence note, Student, Class, Tags, Follow-up, Trace, Report,
Archive, Delete. Say “teacher-approved” for what a teacher has checked. A button
says what happens when it is pressed.

Do not use AI, insights, intelligence, compliance, district-approved,
case-management platform, automation, or generated-document language.

## Anti-slop rules

- No enterprise dashboard chrome, fake metrics, ornamental school imagery, or
  controls for features that do not exist.
- No gradient text, glass panels, downloaded textures, noise filters, arbitrary
  blobs, scrapbook styling, handwritten type, doodles, tape, or sticky notes.
- No rainbow tags, competing accent palette beyond the evidence type families, giant soft shadows, or stacks of
  nested floating cards.
- No eyebrow labels above headings, no em dashes in product copy or page titles,
  and no middle dots between details. Use commas or spacing. Real state badges are fine.
- No broad `transition-all`; animate only the property that communicates state.
- No new one-off button, field, brand, evidence, or confirmation vocabulary
  when a shared pattern exists.
- Keep marigold purposeful and make the teacher approval step explicit.

The home page pairs Georgia headlines and a classroom illustration with
system sans body copy and current application screenshots. Follow a single
fictional student from capture through review to retrieval. Keep the approval step visible.
