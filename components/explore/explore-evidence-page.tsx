"use client";

import {
  ArrowDownWideNarrow,
  ChevronDown,
  Pencil,
  Printer,
  UsersRound,
  List,
} from "lucide-react";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import {
  ExploreFilters,
  type FilterTarget,
} from "@/components/explore/explore-filters";
import {
  dateValidationError,
  describeExploreQuery,
  formatEvidenceDate,
} from "./explore-query-summary";
import { exploreDateContext } from "@/lib/evidence/explore-dates";
import { EvidencePhoto } from "@/components/evidence/evidence-photo";
import {
  runExploreEvidenceQuery,
  runExploreReportQuery,
  runExploreSupportingEvidenceQuery,
} from "@/actions/explore-evidence";
import { EvidenceClassification } from "@/components/evidence/evidence-classification";
import { EvidenceRecordContent } from "@/components/evidence/evidence-record-content";
import { ExploreReportView } from "@/components/explore/explore-report-view";
import { Button } from "@/components/ui/button";
import type {
  ExploreEvidenceOptions,
  ExploreEvidenceQuery,
  ExploreQueryResults,
  ExploreStudentGroup,
} from "@/lib/evidence/explore-evidence-contract";
import { DEFAULT_EXPLORE_QUERY } from "@/lib/evidence/explore-evidence-contract";
import type { StudentSavedEvidenceRecord } from "@/lib/evidence/saved-evidence-record";
import { routes } from "@/lib/routes";

type QueryIntent = "filters" | "view" | "page";

type SupportingState = {
  records: StudentSavedEvidenceRecord[];
  page: number;
  hasNewer: boolean;
  hasOlder: boolean;
  error?: string;
};

type ExploreEvidencePageProps = {
  initialQuery: ExploreEvidenceQuery;
  initialResults: ExploreQueryResults;
  options: ExploreEvidenceOptions;
};

type ExploreReportState = {
  question: string;
  records: StudentSavedEvidenceRecord[];
  totalCount: number;
};

function plural(
  value: number,
  singular: string,
  pluralForm = `${singular}s`
): string {
  return value === 1 ? singular : pluralForm;
}

function EvidenceResultRow({
  record,
  group,
}: {
  record: StudentSavedEvidenceRecord;
  group?: ExploreStudentGroup;
}) {
  const showStudent = !group;
  return (
    <li className="py-5">
      <article
        aria-label={"Saved evidence for " + record.studentDisplayName}
        className={
          "grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-2 sm:gap-x-6 " +
          (showStudent
            ? "md:grid-cols-[20%_1fr_7rem]"
            : "md:grid-cols-[1fr_7rem]")
        }
      >
        {showStudent && (
          <div className="min-w-0">
            <Link
              href={routes.student(record.rosterStudentId)}
              className="focus-ring rounded-sm font-display text-[20px] font-semibold leading-tight underline-offset-4 [overflow-wrap:anywhere] hover:underline"
            >
              {record.studentDisplayName}
            </Link>
            {record.classGroupName && (
              <p className="mt-0.5 text-[13px] text-fg-2 [overflow-wrap:anywhere]">
                {record.classGroupName}
              </p>
            )}
          </div>
        )}
        <time
          dateTime={record.evidenceDate}
          className={
            "row-start-1 pt-1 text-[13px] font-medium tabular-nums text-fg-2 md:row-auto md:text-right " +
            (showStudent
              ? "col-start-2 md:col-start-3"
              : "col-span-2 md:col-span-1 md:col-start-2")
          }
        >
          {formatEvidenceDate(record.evidenceDate)}
        </time>
        <div
          className={
            "col-span-2 flex min-w-0 items-start gap-3 md:col-span-1 md:row-start-1 " +
            (showStudent ? "md:col-start-2" : "md:col-start-1")
          }
        >
          <div className="min-w-0 flex-1 empty:hidden">
            {group && record.classGroupName && record.classGroupName !== group.classGroupName && (
              <p className="mb-1 text-[13px] font-medium text-fg-2 [overflow-wrap:anywhere]">
                Class at capture: {record.classGroupName}
              </p>
            )}
            {record.evidenceType && (
              <p className="mb-1.5">
                <EvidenceClassification label={record.evidenceType} />
              </p>
            )}
            <EvidenceRecordContent
              record={record}
              showPhoto={false}
              showEvidenceType={false}
              compact
              showStructuredSummary={false}
              textClassName="max-w-[68ch] text-[16px]! leading-[1.55]!"
            />
          </div>
          {record.hasPhoto && (
            <EvidencePhoto
              evidenceId={record.id}
              evidenceDate={record.evidenceDate}
              width={record.photoWidth}
              height={record.photoHeight}
              className="size-20! sm:size-24!"
            />
          )}
        </div>
      </article>
    </li>
  );
}

function ResultPagination({
  page,
  hasNewer,
  hasOlder,
  pending,
  onPage,
  label,
  chronological = true,
}: {
  page: number;
  hasNewer: boolean;
  hasOlder: boolean;
  pending: boolean;
  onPage: (page: number) => void;
  label: string;
  chronological?: boolean;
}) {
  if (!hasNewer && !hasOlder) return null;

  return (
    <nav
      aria-label={label}
      className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-3"
    >
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={!hasNewer || pending}
        onClick={() => onPage(page - 1)}
      >
        {chronological ? "Newer" : "Previous"}
      </Button>
      <span className="label text-fg-3">Page {page}</span>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={!hasOlder || pending}
        onClick={() => onPage(page + 1)}
      >
        {chronological ? "Older" : "Next"}
      </Button>
    </nav>
  );
}

function EmptyResults({
  noEvidence,
  onRevise,
}: {
  noEvidence: boolean;
  onRevise: () => void;
}) {
  return (
    <div className="plate px-6 py-12 text-center text-[15px] leading-relaxed text-fg-2">
      <h2 className="font-display text-2xl font-semibold text-fg">
        {noEvidence
          ? "No saved evidence yet."
          : "No evidence matches these filters."}
      </h2>
      <p className="mx-auto mt-2 max-w-[48ch]">
        {noEvidence
          ? "Validated evidence will appear here after you review and save a student-specific capture."
          : "Try a wider date range or remove a filter to include more evidence."}
      </p>
      {noEvidence ? (
        <Button asChild variant="outline" className="mt-5">
          <Link href={routes.feed}>Capture evidence</Link>
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline"
          className="mt-5"
          onClick={onRevise}
        >
          Edit filters
        </Button>
      )}
    </div>
  );
}

export function ExploreEvidencePage({
  initialQuery,
  initialResults,
  options,
}: ExploreEvidencePageProps) {
  const [draftQuery, setDraftQuery] = useState(initialQuery);
  const [appliedQuery, setAppliedQuery] = useState(initialQuery);
  const [results, setResults] = useState(initialResults);

  const [active, setActive] = useState<FilterTarget | null>(null);
  const [queryError, setQueryError] = useState<string | null>(null);
  const retryRequest = useRef<{
    query: ExploreEvidenceQuery;
    page: number;
    intent: QueryIntent;
  } | null>(null);
  const [supporting, setSupporting] = useState<Record<string, SupportingState>>(
    {}
  );
  const [expandedStudents, setExpandedStudents] = useState<string[]>([]);
  const [supportingPendingStudentId, setSupportingPendingStudentId] = useState<
    string | null
  >(null);
  const [report, setReport] = useState<ExploreReportState | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);
  const [isReportPending, startReportTransition] = useTransition();
  const printReportButtonRef = useRef<HTMLButtonElement>(null);
  const [isPending, startQueryTransition] = useTransition();
  const [isSupportingPending, startSupportingTransition] = useTransition();
  const resultsHeadingRef = useRef<HTMLHeadingElement>(null);
  const queryGeneration = useRef(0);

  const hasUnappliedChanges =
    JSON.stringify(draftQuery) !== JSON.stringify(appliedQuery);
  const draftSummary = describeExploreQuery(draftQuery, options);
  const appliedSummary = hasUnappliedChanges
    ? describeExploreQuery(appliedQuery, options)
    : draftSummary;
  const appliedFilters = appliedSummary.labels;
  const appliedKeys = Object.keys(appliedFilters) as FilterTarget[];
  const currentDateError = dateValidationError(draftQuery.date);
  const pending = isPending || isReportPending;

  function clearFilters() {
    edit({ ...DEFAULT_EXPLORE_QUERY, resultView: appliedQuery.resultView });
    setActive(null);
    document.getElementById("filter-student")?.focus();
  }

  function edit(query: ExploreEvidenceQuery) {
    setDraftQuery(query);
    setQueryError(null);
    setReportError(null);
  }

  function runQuery(
    query: ExploreEvidenceQuery,
    page = 1,
    intent: QueryIntent = "page"
  ): void {
    if (pending || dateValidationError(query.date)) return;
    setReportError(null);
    setQueryError(null);
    retryRequest.current = { query, page, intent };
    startQueryTransition(async () => {
      const response = await runExploreEvidenceQuery({
        query,
        page,
        dateContext: exploreDateContext(query.date),
      });
      if (!response.success) {
        setQueryError(response.error);
        return;
      }

      queryGeneration.current += 1;
      setResults(response.results);
      setAppliedQuery(query);
      if (intent === "filters") {
        setDraftQuery(query);
        setActive(null);
      } else if (intent === "view") {
        setDraftQuery((draft) => ({ ...draft, resultView: query.resultView }));
      }
      if (intent !== "view")
        window.setTimeout(() => resultsHeadingRef.current?.focus(), 0);
      setExpandedStudents([]);
      setSupporting({});
    });
  }

  function loadSupportingEvidence(studentId: string, page = 1): void {
    const generation = queryGeneration.current;
    setSupportingPendingStudentId(studentId);
    startSupportingTransition(async () => {
      const response = await runExploreSupportingEvidenceQuery({
        query: appliedQuery,
        studentId,
        page,
        dateContext: exploreDateContext(appliedQuery.date),
      });
      if (generation !== queryGeneration.current) return;
      if (!response.success) {
        setSupporting((state) => ({
          ...state,
          [studentId]: {
            records: state[studentId]?.records ?? [],
            page,
            hasNewer: state[studentId]?.hasNewer ?? false,
            hasOlder: state[studentId]?.hasOlder ?? false,
            error: response.error,
          },
        }));
      } else {
        setSupporting((state) => ({
          ...state,
          [studentId]: {
            records: response.records,
            page: response.page,
            hasNewer: response.hasNewer,
            hasOlder: response.hasOlder,
          },
        }));
      }
      setSupportingPendingStudentId(null);
    });
  }

  function openReport(): void {
    setReportError(null);
    startReportTransition(async () => {
      const response = await runExploreReportQuery({
        query: appliedQuery,
        dateContext: exploreDateContext(appliedQuery.date),
      });
      if (!response.success) {
        setReportError(response.error);
        return;
      }

      setReport({
        question: appliedSummary.question,
        records: response.records,
        totalCount: response.totalCount,
      });
    });
  }

  function closeReport(): void {
    setReport(null);
    window.setTimeout(() => printReportButtonRef.current?.focus(), 0);
  }

  function toggleStudent(student: ExploreStudentGroup): void {
    const isExpanded = expandedStudents.includes(student.id);
    if (isExpanded) {
      setExpandedStudents((ids) => ids.filter((id) => id !== student.id));
      return;
    }
    setExpandedStudents((ids) => [...ids, student.id]);
    if (!supporting[student.id]) loadSupportingEvidence(student.id);
  }

  if (report) {
    return (
      <ExploreReportView
        question={report.question}
        records={report.records}
        totalCount={report.totalCount}
        onBack={closeReport}
      />
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-2 sm:mb-6">
        <h1 className="font-editorial text-[36px] leading-tight sm:text-[46px]">
          Explore
        </h1>
        <Button
          ref={printReportButtonRef}
          type="button"
          variant="outline"
          disabled={
            pending || hasUnappliedChanges || results.counts.evidence === 0
          }
          onClick={openReport}
        >
          <Printer aria-hidden />
          {isReportPending ? "Preparing report…" : "Print report"}
        </Button>
      </header>
      {reportError && (
        <p role="alert" className="mb-3 text-sm font-medium text-danger">
          {reportError}
        </p>
      )}
      <ExploreFilters
        active={active}
        onOpen={setActive}
        draft={draftQuery}
        onChange={edit}
        options={options}
        summary={draftSummary.labels}
        question={draftSummary.question}
        changed={hasUnappliedChanges}
        dateError={currentDateError}
        pending={pending}
        onApply={() => runQuery(draftQuery, 1, "filters")}
        onReset={clearFilters}
        onUndo={() => {
          edit(appliedQuery);
          setActive(null);
          resultsHeadingRef.current?.focus();
        }}
      />
      {queryError ? (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          <p className="font-medium">{queryError}</p>
          <button
            type="button"
            disabled={isPending}
            onClick={() => {
              const request = retryRequest.current;
              if (request)
                runQuery(request.query, request.page, request.intent);
            }}
            className="mt-2 min-h-11 rounded-full px-1 text-[13px] font-semibold underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-fg focus-visible:ring-offset-2"
          >
            Retry
          </button>
        </div>
      ) : null}

      <section
        aria-labelledby="explore-results-heading"
        aria-busy={isPending}
        className="mt-5 sm:mt-7"
      >
        <h2
          ref={resultsHeadingRef}
          tabIndex={-1}
          id="explore-results-heading"
          className="peer sr-only"
        >
          {results.view === "students"
            ? "Students with evidence"
            : appliedKeys.length
              ? "Matching evidence"
              : "All evidence"}
        </h2>
        <div className="flex flex-wrap items-center justify-between gap-x-4 border-b border-line-2 peer-focus-visible:rounded-md peer-focus-visible:ring-2 peer-focus-visible:ring-fg">
          <div
            role="group"
            aria-label="View evidence"
            className="flex items-center gap-5 sm:gap-8"
          >
            {(["evidence", "students"] as const).map((view) => {
              const Icon = view === "evidence" ? List : UsersRound;
              return (
                <button
                  key={view}
                  type="button"
                  aria-pressed={view === results.view}
                  disabled={pending}
                  onClick={() => {
                    if (view !== results.view)
                      runQuery(
                        { ...appliedQuery, resultView: view },
                        1,
                        "view"
                      );
                  }}
                  className="focus-ring -mb-px flex min-h-12 items-center gap-2 border-b-[3px] border-transparent py-2.5 text-[15px] font-semibold text-fg-2 hover:text-fg aria-pressed:border-fg aria-pressed:text-fg sm:text-[17px]"
                >
                  <Icon aria-hidden className="hidden size-[18px] sm:block" />
                  {view === "evidence" ? "Evidence" : "By student"}
                  <span
                    aria-hidden
                    className={
                      "rounded-full px-2 py-0.5 text-[13px] leading-5 tabular-nums " +
                      (view === results.view
                        ? "bg-fg text-night-fg"
                        : "bg-well text-fg-2")
                    }
                  >
                    {results.counts[view]}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="hidden items-center gap-1.5 text-[13px] font-medium text-fg-2 sm:flex">
            <ArrowDownWideNarrow aria-hidden className="size-4" />
            {results.view === "evidence" ? "Newest first" : "Alphabetical"}
          </p>
        </div>
        <p aria-live="polite" className="sr-only">
          {isPending
            ? "Updating results…"
            : results.counts.evidence +
              " " +
              plural(results.counts.evidence, "record") +
              ", " +
              results.counts.students +
              " " +
              plural(results.counts.students, "student")}
        </p>
        {hasUnappliedChanges && (
          <p role="status" className="mt-3 text-sm text-fg-2">
            Filters changed. Update results before printing.
          </p>
        )}
        {appliedKeys.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line pb-3 lg:flex-nowrap lg:py-2">
            <span className="label py-2 text-fg-2">Applied filters</span>
            <ul
              aria-label="Applied filters"
              className="order-last flex min-w-0 basis-full flex-wrap gap-1.5 lg:order-none lg:basis-auto"
            >
              {appliedKeys.map((key) => (
                <li key={key} className="min-w-0">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => setActive(key)}
                    className="focus-ring flex min-h-10 max-w-full items-center gap-2 rounded-md bg-well px-3 py-1 text-left text-[13px] font-medium hover:bg-fg/10 lg:min-h-8"
                  >
                    <span className="[overflow-wrap:anywhere]">
                      {appliedFilters[key]}
                    </span>
                    <Pencil aria-hidden className="size-3 shrink-0 text-fg-2" />
                  </button>
                </li>
              ))}
            </ul>
            {!hasUnappliedChanges && !active && (
              <button
                type="button"
                disabled={pending}
                className="focus-ring ml-auto min-h-10 shrink-0 rounded-sm text-[13px] font-semibold text-fg-2 underline underline-offset-4 lg:min-h-8"
                onClick={clearFilters}
              >
                Clear filters
              </button>
            )}
          </div>
        )}
        {results.counts.evidence === 0 ? (
          <EmptyResults
            noEvidence={appliedKeys.length === 0}
            onRevise={() => setActive(appliedKeys[0])}
          />
        ) : results.view === "evidence" ? (
          <div>
            <ol className="divide-y divide-line">
              {results.records.map((record) => (
                <EvidenceResultRow key={record.id} record={record} />
              ))}
            </ol>
            <ResultPagination
              page={results.page}
              hasNewer={results.hasNewer}
              hasOlder={results.hasOlder}
              pending={pending}
              onPage={(page) => runQuery(appliedQuery, page)}
              label="Evidence result pages"
            />
          </div>
        ) : (
          <div>
            <ol className="divide-y divide-line">
              {results.students.map((student) => {
                const isExpanded = expandedStudents.includes(student.id);
                const supportingState = supporting[student.id];
                const loading =
                  isSupportingPending &&
                  supportingPendingStudentId === student.id;
                return (
                  <li key={student.id}>
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3.5">
                      <div className="min-w-0 sm:flex sm:items-baseline sm:gap-4">
                        <Link
                          href={routes.student(student.id)}
                          className="focus-ring rounded-sm font-display text-xl font-semibold underline-offset-4 [overflow-wrap:anywhere] hover:underline sm:w-[25%]"
                        >
                          {student.displayName}
                        </Link>
                        {student.classGroupName && (
                          <p className="text-[13px] text-fg-2 [overflow-wrap:anywhere] sm:text-sm">
                            {appliedQuery.classIds.length > 0 && "Current class: "}
                            {student.classGroupName}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        aria-label={
                          (isExpanded
                            ? "Hide evidence for "
                            : "Show evidence for ") +
                          student.displayName +
                          ", " +
                          student.matchingEvidenceCount +
                          " matching " +
                          plural(student.matchingEvidenceCount, "record")
                        }
                        aria-expanded={isExpanded}
                        aria-controls={
                          isExpanded
                            ? "supporting-evidence-" + student.id
                            : undefined
                        }
                        disabled={pending || isSupportingPending}
                        onClick={() => toggleStudent(student)}
                        className="focus-ring flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold tabular-nums hover:bg-well aria-expanded:bg-well"
                      >
                        {student.matchingEvidenceCount}{" "}
                        {plural(student.matchingEvidenceCount, "record")}
                        <ChevronDown
                          aria-hidden
                          className={
                            "size-4 " + (isExpanded ? "rotate-180" : "")
                          }
                        />
                      </button>
                    </div>

                    {isExpanded ? (
                      <div
                        id={`supporting-evidence-${student.id}`}
                        className="mb-4 rounded-xl border border-line bg-plate px-4 pb-2 pt-1"
                      >
                        {loading && !supportingState ? (
                          <p role="status" className="py-4 text-sm text-fg-2">
                            Loading supporting evidence…
                          </p>
                        ) : supportingState?.error ? (
                          <div
                            role="alert"
                            className="py-3 text-sm text-danger"
                          >
                            <p>{supportingState.error}</p>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="mt-3"
                              disabled={loading}
                              onClick={() =>
                                loadSupportingEvidence(
                                  student.id,
                                  supportingState.page
                                )
                              }
                            >
                              Retry
                            </Button>
                          </div>
                        ) : supportingState ? (
                          <div>
                            <ol className="divide-y divide-line">
                              {supportingState.records.map((record) => (
                                <EvidenceResultRow
                                  key={record.id}
                                  record={record}
                                  group={student}
                                />
                              ))}
                            </ol>
                            <ResultPagination
                              page={supportingState.page}
                              hasNewer={supportingState.hasNewer}
                              hasOlder={supportingState.hasOlder}
                              pending={loading}
                              onPage={(page) =>
                                loadSupportingEvidence(student.id, page)
                              }
                              label={`Supporting evidence pages for ${student.displayName}`}
                            />
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ol>
            <ResultPagination
              page={results.page}
              hasNewer={results.hasNewer}
              hasOlder={results.hasOlder}
              pending={pending}
              onPage={(page) => runQuery(appliedQuery, page)}
              label="Student result pages"
              chronological={false}
            />
          </div>
        )}
      </section>
    </div>
  );
}
