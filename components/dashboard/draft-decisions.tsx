"use client";

import { useId } from "react";
import { Button } from "@/components/ui/button";
import type { DraftEnding } from "@/lib/drafts/draft-sync";

const PANEL_CLASS =
  "space-y-4 rounded-lg bg-live-soft p-4 outline-none focus-visible:ring-2 focus-visible:ring-fg";
const VALUE_CLASS =
  "whitespace-pre-wrap text-[15px] font-medium text-fg [overflow-wrap:anywhere]";

function focusOnArrival(element: HTMLElement | null): void {
  element?.focus();
}

const ENDED_ELSEWHERE: Record<DraftEnding, { title: string; detail: string }> = {
  approved: {
    title: "Already approved",
    detail:
      "Check the saved observation first. Keeping this work as a new draft lets you create a separate evidence record.",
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
