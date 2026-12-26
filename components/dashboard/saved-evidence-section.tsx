"use client";

import { Fragment, type RefObject } from "react";
import { ArrowUp, ChevronLeft, ChevronRight, X } from "lucide-react";
import {
  EvidenceSearchControl,
  FeedEmptyState,
} from "@/components/dashboard/evidence-feed-controls";
import { RecentCapturesLabel } from "@/components/dashboard/evidence-feed-header";
import { SavedEvidenceRow } from "@/components/dashboard/saved-evidence-row";
import {
  feedResultCountLabel,
  type SavedEvidence,
} from "@/components/dashboard/use-saved-evidence";
import { Button } from "@/components/ui/button";
import {
  evidenceCalendarDayKey,
  formatEvidenceDayLabel,
} from "@/lib/evidence/evidence-calendar-date";

type EvidenceDayProps = {
  evidenceTimeZone: string;
  useRelativeDays: boolean;
  onBackToCapture: () => void;
};

type SavedEvidenceSectionProps = EvidenceDayProps & {
  sectionRef: RefObject<HTMLElement | null>;
  evidence: SavedEvidence;
};

function EvidencePager({
  evidence: { page, hasNewer, hasOlder, isUserRequestPending, goToPage },
  placement,
}: {
  evidence: SavedEvidence;
  placement: "heading" | "footer";
}) {
  if (!hasNewer && !hasOlder) return null;

  const headingPlacement = placement === "heading";
  return (
    <nav
      aria-label={
        headingPlacement
          ? "Evidence pages by results heading"
          : "Evidence pages after results"
      }
      className={
        headingPlacement
          ? "flex shrink-0 items-center gap-1.5"
          : "mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4"
      }
    >
      <div>
        {hasNewer ? (
          <Button
            type="button"
            variant="outline"
            size={headingPlacement ? "icon-xs" : "sm"}
            className="rounded-full"
            onClick={() => goToPage(page - 1)}
            disabled={isUserRequestPending}
            aria-label={`Newer evidence, page ${page - 1}`}
          >
            {headingPlacement ? (
              <ChevronLeft aria-hidden="true" />
            ) : (
              "Newer evidence"
            )}
          </Button>
        ) : null}
      </div>
      <p className="label whitespace-nowrap text-fg-3">Page {page}</p>
      <div>
        {hasOlder ? (
          <Button
            type="button"
            variant="outline"
            size={headingPlacement ? "icon-xs" : "sm"}
            className="rounded-full"
            onClick={() => goToPage(page + 1)}
            disabled={isUserRequestPending}
            aria-label={`Older evidence, page ${page + 1}`}
          >
            {headingPlacement ? (
              <ChevronRight aria-hidden="true" />
            ) : (
              "Older evidence"
            )}
          </Button>
        ) : null}
      </div>
    </nav>
  );
}

function EvidenceDays({
  evidence: { records, hideDeleted },
  evidenceTimeZone,
  useRelativeDays,
  onBackToCapture,
}: EvidenceDayProps & { evidence: SavedEvidence }) {
  if (records.length === 0) return null;

  return (
    <div>
      {records.map((record, index) => {
        const newDay =
          index === 0 ||
          evidenceCalendarDayKey(record.evidenceDate, evidenceTimeZone) !==
            evidenceCalendarDayKey(
              records[index - 1].evidenceDate,
              evidenceTimeZone
            );
        return (
          <Fragment key={record.id}>
            {newDay ? (
              <div
                className={`sticky top-[calc(3.5rem+1px+env(safe-area-inset-top))] z-10 flex items-center gap-3 bg-base py-1 lg:top-[calc(4rem+1px)] lg:py-2 ${index === 0 ? "" : "mt-4"}`}
              >
                <h3>
                  <time
                    dateTime={record.evidenceDate}
                    className="text-[15px] font-semibold text-fg-2"
                  >
                    {formatEvidenceDayLabel(
                      record.evidenceDate,
                      evidenceTimeZone,
                      useRelativeDays
                    )}
                  </time>
                </h3>
                <span className="h-px flex-1 bg-line-2" />
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-11 px-1 lg:hidden"
                  onClick={onBackToCapture}
                >
                  <ArrowUp aria-hidden="true" />
                  Back to capture
                </Button>
              </div>
            ) : null}
            <SavedEvidenceRow
              record={record}
              evidenceTimeZone={evidenceTimeZone}
              onDeleted={hideDeleted}
            />
          </Fragment>
        );
      })}
    </div>
  );
}

function EmptyResults({
  evidence: { appliedQuery, clearSearch, isUserRequestPending },
}: {
  evidence: SavedEvidence;
}) {
  if (appliedQuery) {
    return (
      <FeedEmptyState
        title="No saved evidence matches"
        body="Try another term, student handle, or exact tag."
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={clearSearch}
            disabled={isUserRequestPending}
          >
            Clear search
          </Button>
        }
      />
    );
  }

  return (
    <FeedEmptyState
      title="No saved evidence yet"
      body="Capture an observation, then approve the draft to see it here."
    />
  );
}

export function SavedEvidenceSection({
  sectionRef,
  evidence,
  ...dayProps
}: SavedEvidenceSectionProps) {
  const { appliedQuery, totalMatches } = evidence;

  return (
    <section
      ref={sectionRef}
      className="min-w-0"
      aria-labelledby="evidence-inbox-heading"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <RecentCapturesLabel />
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="text-[13px] text-fg-2">
              {feedResultCountLabel(totalMatches, Boolean(appliedQuery))}
              <span aria-hidden="true"> · </span>
              Newest first
            </p>
            <EvidencePager evidence={evidence} placement="heading" />
          </div>
        </div>

        <EvidenceSearchControl
          key={appliedQuery}
          query={appliedQuery}
          isPending={evidence.isSearching}
          onSearch={evidence.search}
        />
      </div>

      {appliedQuery && totalMatches > 0 && (
        <div className="mt-3 flex items-center gap-2 text-sm">
          <span className="min-w-0 break-words [overflow-wrap:anywhere]">
            Results for “{appliedQuery}”
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={evidence.clearSearch}
            disabled={evidence.isUserRequestPending}
          >
            <X aria-hidden="true" /> Clear search
          </Button>
        </div>
      )}

      <p className="sr-only" role="status" aria-live="polite">
        {evidence.announcement}
      </p>

      <div className="pt-4">
        {evidence.error ? (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger"
          >
            {evidence.error}
          </div>
        ) : null}
        {totalMatches === 0 ? (
          <EmptyResults evidence={evidence} />
        ) : (
          <EvidenceDays evidence={evidence} {...dayProps} />
        )}
        <EvidencePager evidence={evidence} placement="footer" />
      </div>
    </section>
  );
}
