"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactElement } from "react";
import { queryStudentReport } from "@/actions/evidence";
import { Button } from "@/components/ui/button";
import {
  EvidenceReportBody,
  EvidenceReportPageIdentity,
  EvidenceReportPreparedDate,
} from "@/components/reports/evidence-report-body";
import { useStudentCapture } from "@/components/students/use-student-capture";
import { StudentReportFilters } from "@/components/students/student-report-filters";
import { StudentReportPrintAction } from "@/components/students/student-report-print-action";
import { consumeStudentReportFilterHandoff } from "@/lib/evidence/student-report-filter-handoff";
import {
  hasStudentTimelineFilters,
  studentTimelineFiltersKey,
  type StudentTimelineFilters,
} from "@/lib/evidence/student-timeline-query";
import { startOfDateKey } from "@/lib/evidence/date-key";
import { formatReportDateSpan } from "@/lib/evidence/evidence-report-summary";
import { routes } from "@/lib/routes";
import type { StudentCaptureSettings } from "@/lib/students/student-capture-settings";
import type { StudentReportRecordsResult } from "@/lib/evidence/student-report-records";
import type { StudentTimelineStudentRecord } from "@/lib/evidence/student-timeline-records";

type StudentReportPageProps = {
  workspaceId: string;
  initialReport: StudentReportRecordsResult;
  capture: StudentCaptureSettings;
};

const EMPTY_REPORT_FILTERS: StudentTimelineFilters = { query: "", tags: [] };
const REPORT_QUERY_ERROR = "We could not load this student's report. Try again.";

type ReportHeaderProps = {
  printDisabled: boolean;
  student: StudentTimelineStudentRecord;
  filters: StudentTimelineFilters;
  matchingCount: number;
  totalEvidenceCount: number;
  onCapture: (event: MouseEvent<HTMLButtonElement>) => void;
};

function describeReportFilters(filters: StudentTimelineFilters): string[] {
  return [
    filters.evidenceType,
    filters.topic ? `Topic: ${filters.topic}` : undefined,
    filters.tags.length > 0
      ? filters.tags.map((tag) => `#${tag}`).join(" or ")
      : undefined,
    filters.query ? `Matching \u201c${filters.query}\u201d` : undefined,
  ].filter((item): item is string => Boolean(item));
}

function ReportHeader({
  printDisabled,
  student,
  filters,
  matchingCount,
  totalEvidenceCount,
  onCapture,
}: ReportHeaderProps) {
  const filterDescriptions = describeReportFilters(filters);
  const rangeLabel = formatReportDateSpan(
    filters.from ? startOfDateKey(filters.from, 0) : undefined,
    filters.to ? startOfDateKey(filters.to, 0) : undefined,
    "UTC"
  );

  return (
    <header className="mb-6 border-b-2 border-fg pb-6 print:mb-0 print:pb-3">
      <div className="evidence-report-screen-only mb-3 flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm" className="-ml-2 h-auto min-h-10 max-w-full whitespace-normal [overflow-wrap:anywhere]">
          <Link href={routes.student(student.id)}>Back to {student.displayName}</Link>
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <StudentReportPrintAction disabled={printDisabled} />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-haspopup="dialog"
            onClick={onCapture}
          >
            Capture something
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between print:items-center">
        <div className="min-w-0">
          <h1 className="break-words font-editorial text-4xl leading-none text-fg [overflow-wrap:anywhere] sm:text-5xl print:text-[30pt]">
            {student.displayName}
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-fg-2 [overflow-wrap:anywhere] print:mt-1 print:text-[11pt]">
            <span className="font-semibold text-fg print:hidden">Evidence report</span>
            <span className="print:hidden">@{student.mentionHandle}</span>
            {student.classGroupName ? <span>{student.classGroupName}</span> : null}
            {student.schoolLocalId ? <span>Local ID {student.schoolLocalId}</span> : null}
          </div>
        </div>

        <div className="sm:text-right print:shrink-0">
          <p className="hidden font-editorial text-[16pt] text-fg print:block">
            Evidence report
          </p>
          {!rangeLabel ? (
            <div className="print:hidden">
              <p className="label text-fg-3">Period</p>
              <p className="mt-1 font-display text-2xl font-semibold leading-tight text-fg">
                All dates
              </p>
            </div>
          ) : null}
          <EvidenceReportPreparedDate className="label mt-1 text-fg-3" />
        </div>
      </div>
      {hasStudentTimelineFilters(filters) ? (
        <p className="mt-3 text-[13px] leading-relaxed text-fg-2 [overflow-wrap:anywhere]">
          <span className="label mr-2 text-fg-3">Filtered to</span>
          {rangeLabel ? (
            <span className="mr-2 font-semibold text-fg">{rangeLabel}</span>
          ) : null}
          {filterDescriptions.length > 0 ? (
            <span className="mr-2 font-semibold text-fg">
              {filterDescriptions.join(" \u00b7 ")}
            </span>
          ) : null}
          <span className="text-fg-3">
            ({matchingCount} of {totalEvidenceCount}{" "}
            {totalEvidenceCount === 1 ? "entry" : "entries"} match)
          </span>
        </p>
      ) : null}
    </header>
  );
}

function ReportEmptyEvidence({ filtered }: { filtered: boolean }) {
  return (
    <section
      className="evidence-report-print-root"
      aria-labelledby="report-evidence-heading"
    >
      <div className="evidence-report-print-context mb-1 flex flex-wrap items-baseline justify-between gap-3 border-b border-line pb-3">
        <h2
          id="report-evidence-heading"
          className="font-display text-2xl font-semibold text-fg"
        >
          Evidence
        </h2>
      </div>
      <div className="plate px-6 py-12 text-center text-[15px] leading-relaxed text-fg-2">
        {filtered ? (
          <>
            <p className="font-display text-2xl font-semibold text-fg">
              No evidence matches these filters.
            </p>
            <p className="mx-auto mt-2 max-w-[48ch]">
              Try fewer filters or clear them to view all evidence for this
              student.
            </p>
          </>
        ) : (
          <>
            <p className="font-display text-2xl font-semibold text-fg">
              No validated evidence yet.
            </p>
            <p className="mx-auto mt-2 max-w-[48ch]">
              Capture a student-specific note, review it, and this report will
              have evidence to show.
            </p>
          </>
        )}
      </div>
    </section>
  );
}

export function StudentReportPage({
  workspaceId,
  initialReport,
  capture,
}: StudentReportPageProps): ReactElement {
  const [appliedFilters, setAppliedFilters] = useState(EMPTY_REPORT_FILTERS);
  // Block print until the single-use timeline handoff has been checked.
  const [unapplied, setUnapplied] = useState(true);
  const studentId = initialReport.student.id;
  const [report, setReport] = useState(initialReport);
  const [draftOverride, setDraftOverride] = useState<StudentTimelineFilters | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [queryError, setQueryError] = useState<string | null>(null);
  const requestIdRef = useRef(0);
  const pendingHandoffRef = useRef<StudentTimelineFilters | null | undefined>(undefined);

  const loadReport = useCallback(async (filters: StudentTimelineFilters): Promise<void> => {
    const requestId = ++requestIdRef.current;
    setIsPending(true);
    setUnapplied(true);
    setQueryError(null);

    try {
      const result = await queryStudentReport({ studentId, filters });
      if (requestId !== requestIdRef.current) return;

      if (!result.success) {
        setQueryError(result.error);
        return;
      }

      pendingHandoffRef.current = null;
      setReport(result.report);
      setAppliedFilters(result.appliedFilters);
      setDraftOverride(null);
      setUnapplied(false);
    } catch {
      if (requestId === requestIdRef.current) setQueryError(REPORT_QUERY_ERROR);
    } finally {
      if (requestId === requestIdRef.current) setIsPending(false);
    }
  }, [studentId]);

  useEffect(() => {
    if (pendingHandoffRef.current === undefined) {
      try {
        pendingHandoffRef.current = consumeStudentReportFilterHandoff(
          window.sessionStorage, workspaceId, studentId
        );
      } catch {
        pendingHandoffRef.current = null;
      }
    }

    // Consume immediately, but let StrictMode cleanup cancel the first setup.
    const handoff = pendingHandoffRef.current;
    const requestId = requestIdRef.current;
    queueMicrotask(() => {
      if (requestId !== requestIdRef.current) return;
      if (handoff) {
        setDraftOverride(handoff);
        void loadReport(handoff);
      } else {
        setUnapplied(false);
      }
    });

    return () => {
      requestIdRef.current += 1;
    };
  }, [loadReport, studentId, workspaceId]);

  function applyFilters(filters: StudentTimelineFilters): void {
    pendingHandoffRef.current = null;
    void loadReport(filters);
  }

  const { student, evidenceRecords, totalEvidenceCount, options } = report;
  const { openCapture, captureDialog } = useStudentCapture({
    workspaceId,
    student: { ...student, classGroupName: student.classGroupName ?? null },
    ...capture,
    isPageBusy: unapplied,
    onSaved: () => void loadReport(appliedFilters),
  });

  return (
    <>
      <div className="evidence-report-page mx-auto w-full max-w-[880px] px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
        {!unapplied ? (
          <EvidenceReportPageIdentity label={`${student.displayName} · Evidence report`} />
        ) : null}
        <ReportHeader
          printDisabled={unapplied}
          student={student}
          filters={appliedFilters}
          matchingCount={evidenceRecords.length}
          totalEvidenceCount={totalEvidenceCount}
          onCapture={openCapture}
        />
        {queryError ? (
          <div role="alert" className="evidence-report-screen-only mb-4 rounded-lg border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger">
            {queryError}
          </div>
        ) : null}
        <StudentReportFilters
          unapplied={unapplied}
          onUnappliedChange={setUnapplied}
          filters={appliedFilters}
          options={options}
          isPending={isPending}
          draftOverride={draftOverride}
          onApplyFilters={applyFilters}
          onClearFilters={() => applyFilters(EMPTY_REPORT_FILTERS)}
        />
        {evidenceRecords.length === 0 ? (
          <ReportEmptyEvidence filtered={hasStudentTimelineFilters(appliedFilters)} />
        ) : (
          <EvidenceReportBody
            key={studentTimelineFiltersKey(appliedFilters)}
            records={evidenceRecords}
            studentClassName={student.classGroupName}
          />
        )}
      </div>
      {unapplied ? (
        <div className="evidence-report-unapplied-print">
          <p className="font-display text-2xl font-semibold">
            This report was not printed.
          </p>
          <p className="mt-2 text-sm">
            Its filters were changed but not applied. Apply or clear the filter
            changes in ClassTrace, then print again.
          </p>
        </div>
      ) : null}
      {captureDialog}
    </>
  );
}
