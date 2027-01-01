import { Fragment } from "react";
import Link from "next/link";
import { SavedEvidenceRow } from "@/components/dashboard/saved-evidence-row";
import type { SavedEvidence } from "@/components/dashboard/use-saved-evidence";
import { Button } from "@/components/ui/button";
import {
  evidenceCalendarDayKey,
  formatEvidenceDayLabel,
} from "@/lib/evidence/evidence-calendar-date";
import { routes } from "@/lib/routes";

type SavedEvidenceSectionProps = {
  evidence: SavedEvidence;
  evidenceTimeZone: string;
  useRelativeDays: boolean;
};

export function SavedEvidenceSection({
  evidence: { records, totalCount, error, refreshAfterMutation, hideDeleted },
  evidenceTimeZone,
  useRelativeDays,
}: SavedEvidenceSectionProps) {
  return (
    <section className="min-w-0" aria-labelledby="latest-evidence-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2
          id="latest-evidence-heading"
          className="font-editorial text-[1.875rem] leading-none sm:text-[2rem]"
        >
          Latest evidence
        </h2>
        {totalCount > 0 ? (
          <Link
            href={routes.explore}
            className="focus-ring rounded-sm text-sm font-semibold text-fg-2 underline decoration-line-2 underline-offset-4 hover:text-fg hover:decoration-fg"
          >
            {totalCount === 1 ? "Open in Explore" : `Search all ${totalCount}`}
          </Link>
        ) : null}
      </div>

      <div className="pt-4">
        {error ? (
          <div
            role="alert"
            className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-danger-soft px-4 py-2.5 text-sm font-medium text-danger"
          >
            {error}
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={refreshAfterMutation}
            >
              Try again
            </Button>
          </div>
        ) : null}

        {totalCount === 0 ? (
          <p className="border-t border-line-2 py-6 text-[15px] text-fg-2">
            No saved evidence. What you approve next appears here.
          </p>
        ) : null}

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
                  className={`sticky top-[env(safe-area-inset-top)] z-10 flex items-center gap-3 bg-base py-2 lg:top-[calc(4rem+1px)] ${index === 0 ? "" : "mt-4"}`}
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

        {totalCount > records.length && records.length > 0 ? (
          <Button asChild variant="outline" className="mt-6 rounded-full">
            <Link href={routes.explore}>See older evidence in Explore</Link>
          </Button>
        ) : null}
      </div>
    </section>
  );
}
