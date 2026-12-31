"use client";

import { Image as ImageIcon } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { buildEvidenceNotePrefill } from "@/lib/note-processing/build-evidence-note-prefill";
import {
  giveLineTo,
  giveLineToEveryone,
  startLinesAtNames,
  type CaptureQuestion,
  type CaptureShare,
  type EditedNote,
} from "@/lib/students/split-capture";

const listNames = new Intl.ListFormat("en-US", { type: "conjunction" });

/** Two students can share a first name, so then the handle tells them apart. */
function nameShares(shares: CaptureShare[]): Map<string, string> {
  return new Map(
    shares.map(({ handle, name, student }) => {
      if (!student) return [handle, `@${name}`];
      const isShared = shares.some(
        (other) =>
          other.handle !== handle &&
          other.student?.displayName === student.displayName
      );
      return [
        handle,
        isShared ? `${student.displayName} (@${name})` : student.displayName,
      ];
    })
  );
}

const QUOTE_LENGTH = 60;

function quote(text: string): string {
  return text.length > QUOTE_LENGTH
    ? `“${text.slice(0, QUOTE_LENGTH).trimEnd()}…”`
    : `“${text}”`;
}

const choiceClass =
  "h-auto min-h-11 max-w-full bg-plate py-2 text-left whitespace-normal [overflow-wrap:anywhere] lg:min-h-9";

/** Asks what the note leaves open. Every answer is a visible change to it. */
export function CaptureQuestionPrompt({
  question,
  shares,
  onAnswer,
}: {
  question: CaptureQuestion;
  shares: CaptureShare[];
  onAnswer: (edit: (markup: string) => EditedNote) => void;
}) {
  const labelId = useId();
  if (question.kind !== "whose_line" && question.kind !== "name_inside") {
    return null;
  }

  const { line } = question;
  const names = nameShares(shares);
  return (
    <div
      role="group"
      aria-labelledby={labelId}
      className="mt-3 rounded-xl bg-live-soft p-3 text-sm text-fg"
    >
      {question.kind === "whose_line" ? (
        <>
          <p id={labelId} className="font-semibold [overflow-wrap:anywhere]">
            Who is {quote(question.text)} for?
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className={choiceClass}
              onClick={() =>
                onAnswer((markup) => giveLineTo(markup, line, question.above))
              }
            >
              {listNames.format(
                question.above.map((handle) => names.get(handle) ?? handle)
              )}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className={choiceClass}
              onClick={() => onAnswer((markup) => giveLineToEveryone(markup, line))}
            >
              Everyone
            </Button>
          </div>
        </>
      ) : (
        <>
          <p id={labelId} className="[overflow-wrap:anywhere]">
            <strong>{names.get(question.handle)}</strong> is named partway through
            a line.{" "}
            {question.isOnlyName
              ? "If the line is only about them, it can start with their name."
              : "For their own draft, start a line with their name. If the line isn’t about them, remove the @."}
            {!question.isOnlyName && question.forEveryone
              ? ` ${quote(question.forEveryone)} would then be for everyone.`
              : ""}
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className={`mt-2 ${choiceClass}`}
            onClick={() =>
              onAnswer((markup) =>
                question.isOnlyName
                  ? giveLineTo(markup, line, [question.handle])
                  : startLinesAtNames(markup, line)
              )
            }
          >
            {question.isOnlyName
              ? `Give the line to ${names.get(question.handle)}`
              : "Start a line at each name"}
          </Button>
        </>
      )}
    </div>
  );
}

/** Nobody is chosen to begin with, because a photo can show a student's work. */
export function PhotoRecipients({
  shares,
  chosen,
  disabled,
  onChange,
}: {
  shares: CaptureShare[];
  chosen: string[];
  disabled: boolean;
  onChange: (handles: string[]) => void;
}) {
  const labelId = useId();
  const names = nameShares(shares);
  const everyone = shares.map(({ handle }) => handle);
  const hasEveryone = chosen.length === everyone.length;
  const chips = [
    ...everyone.map((handle) => {
      const isChosen = chosen.includes(handle);
      return {
        key: `@${handle}`,
        label: names.get(handle),
        isChosen,
        next: isChosen
          ? chosen.filter((other) => other !== handle)
          : [...chosen, handle],
      };
    }),
    ...(everyone.length > 1
      ? [
          {
            key: "everyone",
            label: "Everyone",
            isChosen: hasEveryone,
            next: hasEveryone ? [] : everyone,
          },
        ]
      : []),
  ];

  return (
    <div role="group" aria-labelledby={labelId}>
      <p id={labelId} className="text-sm font-semibold text-fg">
        Who is this photo for?
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {chips.map(({ key, label, isChosen, next }) => (
          <Button
            key={key}
            type="button"
            size="sm"
            variant="outline"
            aria-pressed={isChosen}
            disabled={disabled}
            className={`${choiceClass} aria-pressed:bg-fg aria-pressed:text-[color:var(--base)]`}
            onClick={() => onChange(next)}
          >
            {label}
          </Button>
        ))}
      </div>
    </div>
  );
}

/** The exact note each draft will start with, before anything is captured. */
export function CapturePreview({
  shares,
  photoFor,
}: {
  shares: CaptureShare[];
  photoFor: string[];
}) {
  const labelId = useId();
  const names = nameShares(shares);
  const groups = new Map<string, CaptureShare[]>();
  for (const share of shares) {
    const note = buildEvidenceNotePrefill(share.rawNote);
    groups.set(note, [...(groups.get(note) ?? []), share]);
  }

  return (
    <section aria-labelledby={labelId} className="mt-4 text-sm text-night-fg">
      <p id={labelId} className="font-semibold">
        What each student gets
      </p>
      <ul className="mt-1 divide-y divide-white/15">
        {[...groups].map(([note, recipients]) => (
          <li
            key={note}
            className="py-1.5 whitespace-pre-line [overflow-wrap:anywhere]"
          >
            {recipients.map(({ handle, student }, index) => (
              <strong key={handle} className="font-semibold">
                {index > 0 ? ", " : ""}
                {names.get(handle)}
                {student ? "" : " (not on your roster)"}
                {photoFor.includes(handle) ? (
                  <ImageIcon
                    role="img"
                    aria-label="with the photo"
                    className="ml-1 inline size-4 align-text-bottom"
                  />
                ) : null}
              </strong>
            ))}{" "}
            <span className="text-night-fg-2">{note || "No note yet"}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
