"use client";

import { useId } from "react";
import { Button } from "@/components/ui/button";
import type { DraftEnding } from "@/lib/drafts/draft-content";
import type { describeConflicts } from "@/lib/drafts/draft-review";

const PANEL_CLASS =
  "space-y-4 rounded-lg bg-live-soft p-4 outline-none focus-visible:ring-2 focus-visible:ring-fg";
const VALUE_CLASS =
  "whitespace-pre-wrap text-[15px] font-medium text-fg [overflow-wrap:anywhere]";

function focusOnArrival(element: HTMLElement | null): void {
  element?.focus();
}

/** Both versions of what two devices changed, for the teacher to choose. */
export function DraftConflictDecision({
  choices,
  onSettle,
}: {
  choices: ReturnType<typeof describeConflicts>;
  onSettle: (keep: "mine" | "theirs") => void;
}) {
  const headingId = useId();
  const versions = [
    { keep: "mine", title: "This device", action: "Keep this device’s version" },
    { keep: "theirs", title: "Other device", action: "Use the other version" },
  ] as const;

  return (
    <section
      ref={focusOnArrival}
      tabIndex={-1}
      aria-labelledby={headingId}
      className={PANEL_CLASS}
    >
      <div>
        <h4 id={headingId} className="font-semibold text-fg">
          Changed on two devices
        </h4>
        <p className="mt-1 text-sm text-fg-2">
          Choose which version to keep. Your other changes are already combined.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {versions.map(({ keep, title, action }) => (
          <div
            key={keep}
            className="flex flex-col gap-3 rounded-lg border border-line-2 bg-plate p-3"
          >
            <h5 className="label text-fg-2">{title}</h5>
            <dl className="max-h-60 space-y-2 overflow-y-auto">
              {choices.map((choice) => (
                <div key={choice.field}>
                  <dt className="text-[13px] text-fg-2">{choice.label}</dt>
                  <dd className={VALUE_CLASS}>{choice[keep]}</dd>
                </div>
              ))}
            </dl>
            <Button
              type="button"
              variant="outline"
              className="mt-auto h-11 whitespace-normal"
              onClick={() => onSettle(keep)}
            >
              {action}
            </Button>
          </div>
        ))}
      </div>
    </section>
  );
}

const ENDED_ELSEWHERE: Record<DraftEnding, { title: string; detail: string }> = {
  approved: {
    title: "Already approved",
    detail:
      "Another version of this draft is saved. The changes you made here are not part of it.",
  },
  discarded: {
    title: "Deleted on another device",
    detail: "You still have changes here that were not saved.",
  },
  expired: {
    title: "No longer in your account",
    detail: "You still have changes here that were not saved.",
  },
};

/** Work that was left behind when its draft ended somewhere else. */
export function EndedDraftDecision({
  endedAs,
  note,
  onKeepAsNew,
  onDelete,
}: {
  endedAs: DraftEnding;
  note: string;
  onKeepAsNew: () => void;
  onDelete: () => void;
}) {
  const headingId = useId();
  const { title, detail } = ENDED_ELSEWHERE[endedAs];

  return (
    <section
      ref={focusOnArrival}
      tabIndex={-1}
      aria-labelledby={headingId}
      className={PANEL_CLASS}
    >
      <div>
        <h4 id={headingId} className="font-semibold text-fg">
          {title}
        </h4>
        <p className="mt-1 text-sm text-fg-2">{detail}</p>
      </div>
      <p className={VALUE_CLASS}>{note}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={onKeepAsNew}>
          Keep as a new draft
        </Button>
        <Button type="button" variant="ghost" onClick={onDelete}>
          Delete these changes
        </Button>
      </div>
    </section>
  );
}
