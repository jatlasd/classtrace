"use client";

import Link from "next/link";
import { Printer } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import {
  runExploreEvidenceQuery,
  runExploreReportQuery,
} from "@/actions/explore-evidence";
import { ExploreFilters } from "@/components/explore/explore-filters";
import {
  dateValidationError,
  describeExploreQuery,
} from "@/components/explore/explore-query-summary";
import { ExploreReportView } from "@/components/explore/explore-report-view";
import {
  EvidenceResults,
  ResultPagination,
  StudentResults,
} from "@/components/explore/explore-results";
import { Button } from "@/components/ui/button";
import { exploreDateContext } from "@/lib/evidence/explore-dates";
import {
  DEFAULT_EXPLORE_QUERY,
  type ExploreEvidenceOptions,
  type ExploreEvidenceQuery,
  type ExploreQueryResults,
} from "@/lib/evidence/explore-evidence-contract";
import type { StudentSavedEvidenceRecord } from "@/lib/evidence/saved-evidence-record";
import { routes } from "@/lib/routes";

/** Long enough that a word is usually finished before it is searched for. */
const TYPING_PAUSE_MS = 300;

/**
 * The search a teacher left to open a student, so it is there when they come
 * back. Only this page's memory has it: never the URL, storage or a log.
 */
let lastSearch: { workspaceId: string; query: ExploreEvidenceQuery } | null =
  null;

type ExploreEvidencePageProps = {
  workspaceId: string;
  initialResults: ExploreQueryResults;
  options: ExploreEvidenceOptions;
};

type ExploreReport = {
  question: string;
  records: StudentSavedEvidenceRecord[];
  totalCount: number;
};

const isSameSearch = (left: ExploreEvidenceQuery, right: ExploreEvidenceQuery) =>
  JSON.stringify(left) === JSON.stringify(right);

/** Whether anything is searched for, in either view. */
const narrows = (query: ExploreEvidenceQuery) =>
  !isSameSearch(
    { ...query, resultView: DEFAULT_EXPLORE_QUERY.resultView },
    DEFAULT_EXPLORE_QUERY
  );

const countOf = (value: number, noun: string) =>
  `${value} ${noun}${value === 1 ? "" : "s"}`;

export function ExploreEvidencePage({
  workspaceId,
  initialResults,
  options,
}: ExploreEvidencePageProps) {
  /** What the search box and filters show. */
  const [query, setQuery] = useState(() =>
    lastSearch?.workspaceId === workspaceId
      ? lastSearch.query
      : DEFAULT_EXPLORE_QUERY
  );
  /** What the results on the page answer. */
  const [found, setFound] = useState({
    query: DEFAULT_EXPLORE_QUERY,
    results: initialResults,
  });
  const [isSearching, setIsSearching] = useState(query !== DEFAULT_EXPLORE_QUERY);
  const [failure, setFailure] = useState<{
    error: string;
    query: ExploreEvidenceQuery;
    page: number;
  } | null>(null);
  const [report, setReport] = useState<ExploreReport | null>(null);
  const [reportError, setReportError] = useState("");
  const [isPreparingReport, startReportTransition] = useTransition();
  const latestSearchRef = useRef(0);
  const typingTimerRef = useRef<number | undefined>(undefined);
  const printButtonRef = useRef<HTMLButtonElement>(null);
  const resultsHeadingRef = useRef<HTMLHeadingElement>(null);
  const { results } = found;
  const isUpToDate = isSameSearch(query, found.query) && !isSearching;

  async function search(next: ExploreEvidenceQuery, page = 1): Promise<void> {
    const request = ++latestSearchRef.current;
    lastSearch = { workspaceId, query: next };
    setIsSearching(true);
    setFailure(null);
    const response = await runExploreEvidenceQuery({
      query: next,
      page,
      dateContext: exploreDateContext(next.date),
    }).catch(() => ({
      success: false as const,
      error: "We could not reach ClassTrace. Check your connection.",
    }));
    // A newer search is on its way, so this answer is already out of date.
    if (request !== latestSearchRef.current) return;
    setIsSearching(false);
    if (!response.success) {
      setFailure({ error: response.error, query: next, page });
      return;
    }
    setFound({ query: next, results: response.results });
  }

  function change(next: ExploreEvidenceQuery, delay = 0): void {
    setQuery(next);
    setReportError("");
    window.clearTimeout(typingTimerRef.current);
    // Results stay as they were until both dates make sense.
    if (dateValidationError(next.date)) return;
    if (delay === 0) void search(next);
    else typingTimerRef.current = window.setTimeout(() => void search(next), delay);
  }

  function clear(): void {
    change({ ...DEFAULT_EXPLORE_QUERY, resultView: query.resultView });
    // The button that was pressed is about to go.
    resultsHeadingRef.current?.focus({ preventScroll: true });
  }

  async function goToPage(page: number): Promise<void> {
    await search(found.query, page);
    resultsHeadingRef.current?.focus();
  }

  const resumeSearch = useEffectEvent(() => {
    if (query !== DEFAULT_EXPLORE_QUERY) void search(query);
  });
  useEffect(() => {
    typingTimerRef.current = window.setTimeout(resumeSearch, 0);
    return () => window.clearTimeout(typingTimerRef.current);
  }, []);

  function openReport(): void {
    setReportError("");
    startReportTransition(async () => {
      const response = await runExploreReportQuery({
        query: found.query,
        dateContext: exploreDateContext(found.query.date),
      });
      if (!response.success) {
        setReportError(response.error);
        return;
      }
      setReport({
        question: describeExploreQuery(found.query, options).question,
        records: response.records,
        totalCount: response.totalCount,
      });
    });
  }

  if (report) {
    return (
      <ExploreReportView
        {...report}
        onBack={() => {
          setReport(null);
          window.setTimeout(() => printButtonRef.current?.focus(), 0);
        }}
      />
    );
  }

  const isEmpty = results.counts.evidence === 0;
  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2 sm:mb-6">
        <h1 className="font-editorial text-[36px] leading-tight sm:text-[46px]">
          Explore
        </h1>
        <Button
          ref={printButtonRef}
          type="button"
          variant="outline"
          disabled={!isUpToDate || isEmpty || isPreparingReport}
          onClick={openReport}
        >
          <Printer aria-hidden="true" />
          {isPreparingReport ? "Preparing report…" : "Print report"}
        </Button>
      </header>
      {reportError ? (
        <p role="alert" className="mb-3 text-sm font-medium text-danger">
          {reportError}
        </p>
      ) : null}

      {isEmpty && !narrows(found.query) && isUpToDate ? (
        <div className="plate max-w-2xl rounded-3xl p-6 sm:p-9">
          <h2 className="font-display text-2xl font-semibold">
            Nothing to look through yet
          </h2>
          <p className="mt-2 max-w-[52ch] text-[15px] leading-relaxed text-fg-2">
            Every note you approve can be found here by student, date, topic or
            any word in it.
          </p>
          <Button asChild className="mt-5 rounded-full">
            <Link href={routes.feed}>Write a note</Link>
          </Button>
        </div>
      ) : (
        <>
          <ExploreFilters
            query={query}
            options={options}
            onType={(text) => change({ ...query, text }, TYPING_PAUSE_MS)}
            onChange={change}
          />
          {failure ? (
            <div
              role="alert"
              className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-danger-soft px-4 py-2.5 text-sm font-medium text-danger"
            >
              {failure.error}
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => void search(failure.query, failure.page)}
              >
                Try again
              </Button>
            </div>
          ) : null}

          <section
            aria-labelledby="explore-results-heading"
            aria-busy={isSearching}
            className="mt-2"
          >
            <h2
              ref={resultsHeadingRef}
              tabIndex={-1}
              id="explore-results-heading"
              className="peer sr-only"
            >
              {results.view === "students"
                ? "Students with evidence"
                : narrows(found.query)
                  ? "Matching evidence"
                  : "All evidence"}
            </h2>
            <div className="flex items-center justify-between gap-x-4 border-b border-line-2 peer-focus-visible:rounded-md peer-focus-visible:ring-2 peer-focus-visible:ring-fg">
              <div
                role="group"
                aria-label="View evidence"
                className="flex items-center gap-6 sm:gap-8"
              >
                {(["evidence", "students"] as const).map((view) => (
                  <button
                    key={view}
                    type="button"
                    aria-pressed={view === query.resultView}
                    onClick={() => {
                      if (view !== query.resultView)
                        change({ ...query, resultView: view });
                    }}
                    className="focus-ring -mb-px flex min-h-12 items-center gap-2 border-b-[3px] border-transparent py-2.5 text-[15px] font-semibold text-fg-2 hover:text-fg aria-pressed:border-fg aria-pressed:text-fg sm:text-[17px]"
                  >
                    {view === "evidence" ? "Evidence" : "By student"}
                    <span
                      aria-hidden="true"
                      className={`rounded-full px-2 py-0.5 text-[13px] leading-5 tabular-nums ${
                        view === query.resultView
                          ? "bg-fg text-night-fg"
                          : "bg-well text-fg-2"
                      }`}
                    >
                      {results.counts[view]}
                    </span>
                  </button>
                ))}
              </div>
              {narrows(query) ? (
                <button
                  type="button"
                  onClick={clear}
                  className="focus-ring min-h-11 shrink-0 rounded-sm text-sm font-semibold text-fg-2 underline decoration-line-2 underline-offset-4 hover:text-fg hover:decoration-fg"
                >
                  Clear all
                </button>
              ) : (
                <p className="hidden text-[13px] font-medium text-fg-2 sm:block">
                  {results.view === "evidence" ? "Newest first" : "Alphabetical"}
                </p>
              )}
            </div>
            <p aria-live="polite" className="sr-only">
              {isSearching
                ? ""
                : `${countOf(results.counts.evidence, "record")}, ${countOf(results.counts.students, "student")}`}
            </p>

            <div
              className={`transition-opacity duration-150 motion-reduce:transition-none ${isSearching ? "opacity-50" : ""}`}
            >
              {isEmpty ? (
                <div className="py-12 text-[15px] text-fg-2">
                  <h3 className="font-display text-2xl font-semibold text-fg">
                    Nothing matches
                  </h3>
                  <p className="mt-2 max-w-[48ch] leading-relaxed">
                    Try fewer words or take a filter away.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-5 rounded-full"
                    onClick={clear}
                  >
                    Show everything
                  </Button>
                </div>
              ) : results.view === "evidence" ? (
                <EvidenceResults records={results.records} query={found.query} />
              ) : (
                <StudentResults
                  key={JSON.stringify([found.query, results.page])}
                  students={results.students}
                  query={found.query}
                  disabled={isSearching}
                />
              )}
              <ResultPagination
                page={results.page}
                hasNewer={results.hasNewer}
                hasOlder={results.hasOlder}
                pending={isSearching}
                onPage={(page) => void goToPage(page)}
                label={
                  results.view === "evidence"
                    ? "Evidence result pages"
                    : "Student result pages"
                }
                chronological={results.view === "evidence"}
              />
            </div>
          </section>
        </>
      )}
    </div>
  );
}
