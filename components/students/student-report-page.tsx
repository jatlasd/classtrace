"use client";

import Link from "next/link";
import { useEffect, useMemo, type ReactElement } from "react";
import { ArrowLeft } from "lucide-react";
import { runExploreReportQuery } from "@/actions/explore-evidence";
import { ExploreFilters } from "@/components/explore/explore-filters";
import { describeExploreQuery } from "@/components/explore/explore-query-summary";
import { useEvidenceSearch } from "@/components/explore/use-evidence-search";
import { EvidenceReport } from "@/components/reports/evidence-report";
import { StudentEvidenceExportAction } from "@/components/students/student-evidence-export-action";
import { studentFilterOptions } from "@/components/students/student-filter-options";
import { Button } from "@/components/ui/button";
import { exploreDateContext } from "@/lib/evidence/explore-dates";
import { studentEvidenceQuery } from "@/lib/evidence/explore-evidence-contract";
import { recallSearch, rememberSearch } from "@/lib/evidence/remembered-search";
import type { StudentSavedEvidenceRecord } from "@/lib/evidence/saved-evidence-record";
import type { StudentEvidenceOverview } from "@/lib/evidence/student-evidence-overview";
import { routes } from "@/lib/routes";

type ReportResults = {
  records: StudentSavedEvidenceRecord[];
  totalCount: number;
};

export function StudentReportPage({
  workspaceId,
  overview,
  initialReport,
}: {
  workspaceId: string;
  overview: StudentEvidenceOverview;
  initialReport: ReportResults;
}): ReactElement {
  const { student, evidenceCount } = overview;
  const everything = useMemo(
    () => studentEvidenceQuery(student.id),
    [student.id]
  );
  const options = useMemo(() => studentFilterOptions(overview), [overview]);
  const search = useEvidenceSearch<ReportResults>({
    everything,
    initialResults: initialReport,
    startWith: recallSearch(workspaceId, student.id),
    run: async (query) => {
      const response = await runExploreReportQuery({
        query,
        dateContext: exploreDateContext(query.date),
      });
      return response.success ? { success: true, results: response } : response;
    },
  });
  const { query, found, failure, isUpToDate } = search;
  const { records, totalCount } = found.results;
  const foundAll = JSON.stringify(found.query) === JSON.stringify(everything);
  const isNarrowed = JSON.stringify(query) !== JSON.stringify(everything);

  // The student's page picks this up, by the link here or the back button.
  useEffect(
    () => rememberSearch(query, workspaceId, student.id),
    [query, student.id, workspaceId]
  );

  return (
    <EvidenceReport
      back={
        <Link
          href={routes.student(student.id)}
          className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-medium text-fg-2 [overflow-wrap:anywhere] hover:underline"
        >
          <ArrowLeft aria-hidden className="size-4 shrink-0" />
          {student.displayName}
        </Link>
      }
      actions={
        evidenceCount > 0 ? (
          <StudentEvidenceExportAction
            studentId={student.id}
            evidenceCount={evidenceCount}
          />
        ) : null
      }
      filters={
        evidenceCount > 1 ? (
          <>
            <ExploreFilters
              query={query}
              options={options}
              label={`Search evidence for ${student.displayName}`}
              placeholder="Only print what mentions…"
              onType={search.type}
              onChange={search.change}
            />
            {failure ? (
              <div
                role="alert"
                className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-danger-soft px-4 py-2.5 text-sm font-medium text-danger"
              >
                {failure.error}
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => void search.retry()}
                >
                  Try again
                </Button>
              </div>
            ) : null}
            {isNarrowed ? (
              <p className="mb-2 flex flex-wrap items-center justify-between gap-x-4 text-[15px]">
                <span role="status" className="font-semibold">
                  {isUpToDate
                    ? `${totalCount} of ${evidenceCount} entries`
                    : "Updating…"}
                </span>
                <button
                  type="button"
                  onClick={() => search.change(everything)}
                  className="focus-ring min-h-11 rounded-sm text-sm font-semibold text-fg-2 underline decoration-line-2 underline-offset-4 hover:text-fg hover:decoration-fg"
                >
                  Clear all
                </button>
              </p>
            ) : null}
          </>
        ) : null
      }
      title={student.displayName}
      details={[
        student.classGroupName ?? "",
        student.schoolLocalId ? `Local ID ${student.schoolLocalId}` : "",
      ].filter(Boolean)}
      question={
        foundAll
          ? undefined
          : `${describeExploreQuery(found.query, options).question} ${totalCount} of ${evidenceCount} entries.`
      }
      pageLabel={`${student.displayName}, evidence report`}
      records={records}
      matchingCount={totalCount}
      studentClassName={student.classGroupName}
      isReady={isUpToDate}
      empty={
        records.length > 0 ? undefined : (
          <div className="plate max-w-2xl rounded-3xl p-6 sm:p-9">
            <h1 className="font-display text-2xl font-semibold">
              {foundAll ? "Nothing to print yet" : "Nothing matches"}
            </h1>
            <p className="mt-2 max-w-[52ch] text-[15px] leading-relaxed text-fg-2 [overflow-wrap:anywhere]">
              {foundAll
                ? `Evidence you approve for ${student.displayName} can be printed or exported from here.`
                : "Try fewer words or take a filter away."}
            </p>
          </div>
        )
      }
    />
  );
}
