"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactElement } from "react";
import { queryStudentReport } from "@/actions/evidence";
import { Button } from "@/components/ui/button";
import {
  EvidenceReportBody,
  EvidenceReportPageIdentity,
  EvidenceReportPreparedDate,
} from "@/components/reports/evidence-report-body";
import {
  StudentReportFilters,
  StudentReportUnappliedFiltersProvider,
  useSetStudentReportUnappliedFilters,
  useStudentReportUnappliedFilters,
} from "@/components/students/student-report-filters";
import { StudentReportPrintAction } from "@/components/students/student-report-print-action";
import { consumeStudentReportFilterHandoff } from "@/lib/evidence/student-report-filter-handoff";
import {
  hasStudentTimelineFilters,
  studentTimelineFiltersKey,
  type StudentTimelineFilters,
} from "@/lib/evidence/student-timeline-query";
import { formatReportDateSpan } from "@/lib/evidence/evidence-report-summary";
import { routes } from "@/lib/routes";
import type {
  StudentReportRecordsResult,
  StudentReportStudent,
} from "@/lib/evidence/student-report-records";

type StudentReportPageProps = {
  workspaceId: string;
  initialReport: StudentReportRecordsResult;
};

const EMPTY_REPORT_FILTERS: StudentTimelineFilters = { query: "", tags: [] };
const REPORT_QUERY_ERROR = "We could not load this student's report. Try again.";

type ReportHeaderProps = {
  student: StudentReportStudent;
  filters: StudentTimelineFilters;
  matchingCount: number;
  totalEvidenceCount: number;
};

function calendarDate(value: string | undefined): Date | undefined {
  if (!value) {
    return undefined;
  }

  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function describeReportFilters(filters: StudentTimelineFilters): string[] {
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
  student,
  filters,
  matchingCount,
  totalEvidenceCount,
}: ReportHeaderProps) {
  const filterDescriptions = describeReportFilters(filters);
  const rangeLabel = formatReportDateSpan(
    calendarDate(filters.from),
    calendarDate(filters.to),
    "UTC"
  );

  return (
    <header className="mb-6 border-b-2 border-fg pb-6 print:mb-0 print:pb-3">
      <div className="evidence-report-screen-only mb-3 flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm" className="-ml-2 h-auto min-h-10 max-w-full whitespace-normal [overflow-wrap:anywhere]">
          <Link href={routes.student(student.id)}>Back to {student.displayName}</Link>
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <StudentReportPrintAction />
          <Button asChild variant="ghost" size="sm">
            <Link href={routes.captureForStudent(student.id)}>Capture something</Link>
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between print:items-center">
        <div className="min-w-0">
          <h1 className="break-words font-display text-4xl font-semibold leading-none text-fg [overflow-wrap:anywhere] sm:text-5xl print:text-[30pt]">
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
          <p className="hidden font-display text-[16pt] font-semibold text-fg print:block">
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

export function StudentReportPage(props: StudentReportPageProps): ReactElement {
  const [appliedFilters, setAppliedFilters] = useState(EMPTY_REPORT_FILTERS);
  const appliedKey = studentTimelineFiltersKey(appliedFilters);

  return (
    <StudentReportUnappliedFiltersProvider appliedKey={appliedKey} initiallyUnapplied>
      <StudentReportContent
        {...props}
        appliedFilters={appliedFilters}
        setAppliedFilters={setAppliedFilters}
        appliedKey={appliedKey}
      />
    </StudentReportUnappliedFiltersProvider>
  );
}

function StudentReportContent({
  workspaceId,
  initialReport,
  appliedFilters,
  setAppliedFilters,
  appliedKey,
}: StudentReportPageProps & {
  appliedFilters: StudentTimelineFilters;
  setAppliedFilters: (filters: StudentTimelineFilters) => void;
  appliedKey: string;
}): ReactElement {
  const studentId = initialReport.student.id;
  const [report, setReport] = useState(initialReport);
  const [draftOverride, setDraftOverride] = useState<StudentTimelineFilters | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [queryError, setQueryError] = useState<string | null>(null);
  const setUnapplied = useSetStudentReportUnappliedFilters();
  const unapplied = useStudentReportUnappliedFilters();
  const requestIdRef = useRef(0);
  const pendingHandoffRef = useRef<{
    filters: StudentTimelineFilters;
    request: ReturnType<typeof queryStudentReport>;
  } | null | undefined>(undefined);

  const loadReport = useCallback(async (
    filters: StudentTimelineFilters,
    request?: ReturnType<typeof queryStudentReport>
  ): Promise<void> => {
    const requestId = ++requestIdRef.current;
    setIsPending(true);
    setUnapplied(true);
    setQueryError(null);

    try {
      const result = await (request ?? queryStudentReport({ studentId, filters }));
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
  }, [studentId, setAppliedFilters, setUnapplied]);

  useEffect(() => {
    if (pendingHandoffRef.current === undefined) {
      let filters: StudentTimelineFilters | null = null;
      try {
        filters = consumeStudentReportFilterHandoff(window.sessionStorage, workspaceId, studentId);
      } catch {
        // Accessing the storage property itself can fail.
      }
      const consumedFilters = filters;
      pendingHandoffRef.current = consumedFilters ? {
        filters: consumedFilters,
        // StrictMode replays this effect. Both setups share the one request.
        request: Promise.resolve().then(() => queryStudentReport({ studentId, filters: consumedFilters })),
      } : null;
    }

    const handoff = pendingHandoffRef.current;
    const requestId = requestIdRef.current;
    queueMicrotask(() => {
      if (requestId !== requestIdRef.current) return;
      if (handoff) {
        setDraftOverride(handoff.filters);
        void loadReport(handoff.filters, handoff.request);
      } else {
        setUnapplied(false);
      }
    });

    return () => {
      requestIdRef.current += 1;
    };
  }, [loadReport, setUnapplied, studentId, workspaceId]);

  function applyFilters(filters: StudentTimelineFilters): void {
    pendingHandoffRef.current = null;
    void loadReport(filters);
  }

  const { student, evidenceRecords, totalEvidenceCount, options } = report;

  return (
    <div className="evidence-report-page mx-auto w-full max-w-[880px] px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      {!unapplied ? (
        <EvidenceReportPageIdentity label={`${student.displayName} · Evidence report`} />
      ) : null}
      <ReportHeader
        student={student}
        filters={appliedFilters}
        matchingCount={evidenceRecords.length}
        totalEvidenceCount={totalEvidenceCount}
      />
      {queryError ? (
        <div role="alert" className="evidence-report-screen-only mb-4 rounded-lg border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger">
          {queryError}
        </div>
      ) : null}
      <StudentReportFilters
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
          key={appliedKey}
          records={evidenceRecords}
          studentClassName={student.classGroupName}
        />
      )}
    </div>
  );
}
