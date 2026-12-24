"use client";

import Image from "next/image";
import { useEffect, useRef, type ReactNode } from "react";
import { Check } from "lucide-react";
import { holdOut, stage } from "./elephant/stage";
import { NINA_NOTE, NINA_TAG, useVisit } from "./landing-visit";

const NOTE_LIMIT = 160;
const OTHER_NOTES = [
  { label: "Mary’s paragraph", note: "@mary used her graphic organizer and extra time to finish the paragraph" },
  { label: "Stacy’s quiz", note: "@stacy got 7 out of 10 on the decimals quiz, needed help with regrouping" },
  { label: "A call home", note: "called home about missing work for @rowan" },
];

/** Highlights the words the rules picked up, inside the note itself. */
function marked(note: string, words: readonly string[]): ReactNode[] {
  const parts: ReactNode[] = [];
  const targets = [...words].sort((a, b) => b.length - a.length);
  let rest = 0;
  while (rest < note.length) {
    const next = targets
      .map((word) => ({ word, at: note.toLowerCase().indexOf(word.toLowerCase(), rest) }))
      .filter(({ at }) => at >= 0)
      .sort((a, b) => a.at - b.at)[0];
    if (!next) break;
    parts.push(note.slice(rest, next.at));
    parts.push(<mark key={next.at}>{note.slice(next.at, next.at + next.word.length)}</mark>);
    rest = next.at + next.word.length;
  }
  return [...parts, note.slice(rest)];
}

export function SceneFeed() {
  const { note, tag, write, filed, student, problem, approved, approve } = useVisit();
  const composer = useRef<HTMLDivElement>(null);
  const slip = useRef<HTMLDivElement>(null);

  // The trunk comes over while someone is writing, and takes the note on approval.
  useEffect(
    () =>
      holdOut(() => {
        const card = composer.current;
        if (slip.current?.getAnimations?.().length) {
          const box = slip.current.getBoundingClientRect();
          return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
        }
        if (!card?.contains(document.activeElement)) return null;
        const box = card.getBoundingClientRect();
        if (box.bottom < 0 || box.top > window.innerHeight) return null;
        return { x: box.left - 4, y: box.top + box.height * 0.55 };
      }),
    [],
  );

  function hand() {
    if (problem || approved) return;
    approve();
    const [card, from, to] = [slip.current, composer.current, stage.locate?.("patch")];
    if (!card?.animate || !from || !to || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = from.getBoundingClientRect();
    const start = { x: box.left + 30, y: box.top + 60 };
    card.animate(
      [
        { opacity: 1, transform: `translate(${start.x}px, ${start.y}px) rotate(0deg)` },
        { opacity: 1, transform: `translate(${(start.x + to.x) / 2 - 80}px, ${Math.min(start.y, to.y) - 90}px) rotate(-9deg) scale(0.7)`, offset: 0.55 },
        { opacity: 1, transform: `translate(${to.x - 130}px, ${to.y - 40}px) rotate(3deg) scale(0.3)`, offset: 0.95 },
        { opacity: 0, transform: `translate(${to.x - 130}px, ${to.y - 40}px) rotate(3deg) scale(0.28)` },
      ],
      { duration: 950, easing: "cubic-bezier(.5,0,.4,1)" },
    );
  }

  const rows = [
    ...filed.found,
    ...(tag && !filed.tags.includes(tag)
      ? [{ words: `#${tag}`, filed: [{ field: "Your tag", value: "" }] }]
      : []),
  ];

  return (
    <section
      id="how"
      data-scene="feed"
      data-ground="#bfe6d5"
      aria-labelledby="feed-heading"
      className="scene feed"
    >
      <div data-stand="feed" className="stand feed-stand">
        <Image src="/landing/elephant-feed.webp" alt="" width={1240} height={923} loading="lazy" unoptimized />
      </div>
      <div className="feed-side">
        <h2 id="feed-heading">Go on, tell it something.</h2>
        <p className="lead">
          One sentence, however it comes out. Use @ for the student. Change this
          one or write your own.
        </p>
        <div ref={composer} className="composer">
          <label htmlFor="landing-note">What happened?</label>
          <div className="composer-page">
            <div aria-hidden="true" className="composer-text composer-marks">
              {marked(note, [...filed.found.map(({ words }) => words), ...(note.match(/@[a-zA-Z0-9_-]+/g) ?? [])])}{" "}
            </div>
            <textarea
              id="landing-note"
              className="composer-text"
              rows={3}
              maxLength={NOTE_LIMIT}
              spellCheck={false}
              autoComplete="off"
              value={note}
              aria-describedby="feed-status"
              onChange={(event) => write(event.target.value, tag)}
            />
          </div>
          <div className="composer-others">
            <span>Or try</span>
            {OTHER_NOTES.map((other) => (
              <button key={other.label} type="button" onClick={() => write(other.note, null)}>
                {other.label}
              </button>
            ))}
            {note !== NINA_NOTE && (
              <button type="button" onClick={() => write(NINA_NOTE, NINA_TAG)}>
                Nina’s decimals
              </button>
            )}
          </div>
        </div>

        <div className="filing">
          <p className="filing-head">
            <strong>{student ?? "Somebody"}</strong>, {filed.evidenceType.toLowerCase()}
          </p>
          {rows.length > 0 && (
            <ul aria-label="What the rules found">
              {rows.map(({ words, filed: fields }) => (
                <li key={words.toLowerCase()}>
                  <mark>{words}</mark>
                  <span>
                    {fields.map(({ field, value }) => (
                      <span key={field + value}>
                        {field}
                        {field !== "Your tag" && <strong> {value}</strong>}
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <label className="tag-choice">
            <input
              type="checkbox"
              checked={tag === NINA_TAG}
              onChange={(event) => write(note, event.target.checked ? NINA_TAG : null)}
            />
            <span>
              Tag it <strong>#{NINA_TAG}</strong>. Tags are your own words, and
              they’re how you find it again.
            </span>
          </label>
        </div>

        <div className="approval">
          <button type="button" className="chunk chunk-marigold" aria-disabled={Boolean(problem || approved)} onClick={hand}>
            {approved ? (
              <>
                <Check aria-hidden="true" /> Approved
              </>
            ) : (
              "Approve and save"
            )}
          </button>
          <p id="feed-status" role="status">
            {problem ??
              (approved
                ? `Saved for ${approved.student}, exactly as you approved it. Keep scrolling and you’ll find it on the elephant.`
                : `Nothing is saved until you say so. This is still a draft about ${student}.`)}
          </p>
        </div>

        <div className="no-ai">
          <h3>There’s no generative AI in this elephant.</h3>
          <p>
            It looks for words it knows, so the same note gets filed the same way
            every time. When it gets one wrong, you change it. This box runs the
            real rules in your browser, and nothing you type here is sent or
            saved.
          </p>
        </div>
      </div>
      <div ref={slip} aria-hidden="true" className="slip">
        {filed.evidenceNote}
      </div>
    </section>
  );
}
