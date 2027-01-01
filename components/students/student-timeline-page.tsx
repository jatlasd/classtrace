"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { memo, useEffect, useMemo, useId, useRef, useState, type FormEvent, type MouseEvent, type ReactElement } from "react";
import { ArrowLeft, ChevronDown, PenLine, Printer, Search, SlidersHorizontal } from "lucide-react";
import { queryStudentTimeline } from "@/actions/evidence";
import {
  EvidenceClassification,
  EvidenceTypeMark,
} from "@/components/evidence/evidence-classification";
import { EvidenceRecordContent } from "@/components/evidence/evidence-record-content";
import { EvidencePhoto } from "@/components/evidence/evidence-photo";
import { RelativeDay } from "@/components/evidence/relative-day";
import { StudentEvidenceExportAction } from "@/components/students/student-evidence-export-action";
import {
  draftDateError,
  filterDraftFrom,
  filtersFromDraft,
  StudentEvidenceFilterFields,
} from "@/components/students/student-evidence-filter-fields";
import { StudentQuickJump } from "@/components/students/student-quick-jump";
import { useStudentCapture } from "@/components/students/use-student-capture";
import { Button } from "@/components/ui/button";
import type { SavedEvidenceRecord } from "@/lib/evidence/saved-evidence-record";
import type {
  StudentTimelineResult,
  StudentTimelineStudentRecord,
} from "@/lib/evidence/student-timeline-records";
import {
  filterLoadedTimeline,
  hasStudentTimelineFilters,
  studentTimelineFiltersKey,
  type StudentTimelineInput,
} from "@/lib/evidence/student-timeline-query";
import { saveStudentReportFilterHandoff } from "@/lib/evidence/student-report-filter-handoff";
import { routes } from "@/lib/routes";
import type { StudentCaptureSettings } from "@/lib/students/student-capture-settings";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

type StudentTimelinePageProps = {
  workspaceId: string;
  initialTimeline: StudentTimelineResult;
  capture: StudentCaptureSettings;
};

type OpenCapture = (event: MouseEvent<HTMLButtonElement>) => void;

type StudentTimelineEvidenceItemProps = {
  record: SavedEvidenceRecord;
};

type TimelineAction = "search" | "filters" | "tag" | "clear" | "page" | "saved";

const EMPTY_TIMELINE_FILTERS: StudentTimelineInput = { page: 1, query: "", tags: [] };
const TIMELINE_QUERY_ERROR = "We could not load this student's evidence. Try again.";
const EVIDENCE_HEADING_ID = "student-evidence-heading";

function formatTimelineDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recently";
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
  }).format(date);
}

function formatMonth(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recently";
  return new Intl.DateTimeFormat("en", {
    month: "long",
    year: "numeric",
  }).format(date);
}

function formatLongDate(value: string): string | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function describeSpan(summary: StudentTimelineResult["summary"]): string | null {
  if (!summary.firstEvidenceDate || !summary.lastEvidenceDate) return null;
  const first = formatLongDate(summary.firstEvidenceDate);
  const last = formatLongDate(summary.lastEvidenceDate);
  if (!first || !last) return null;
  return first === last ? first : `${first} – ${last}`;
}

function groupByMonth(records: SavedEvidenceRecord[]) {
  const groups: {
    key: string;
    label: string;
    records: SavedEvidenceRecord[];
  }[] = [];

  for (const record of records) {
    const date = new Date(record.evidenceDate);
    const key = Number.isNaN(date.getTime())
      ? "recent"
      : `${date.getFullYear()}-${date.getMonth()}`;
    const group = groups.at(-1);
    if (group?.key === key) {
      group.records.push(record);
    } else {
      groups.push({
        key,
        label: formatMonth(record.evidenceDate),
        records: [record],
      });
    }
  }

  return groups;
}

function resultCountLabel(count: number, filtered: boolean): string {
  if (filtered) return `${count} matching ${count === 1 ? "record" : "records"}`;
  return `${count} ${count === 1 ? "record" : "records"}`;
}

function firstName(displayName: string): string {
  return displayName.trim().split(/\s+/)[0] || displayName;
}

function StudentProfileHeader({
  student,
  summary,
  onCapture,
}: {
  student: StudentTimelineStudentRecord;
  summary: StudentTimelineResult["summary"];
  onCapture: OpenCapture;
}) {
  const evidenceCount = summary.totalEvidenceCount;
  const span = describeSpan(summary);
  const [reportsOpen, setReportsOpen] = useState(false);

  return (
    <header className="mb-4 [overflow-wrap:anywhere]">
      <div className="mb-1 flex items-center justify-between gap-3">
        <Link
          href={routes.roster}
          className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-medium text-fg-2 hover:underline"
        >
          <ArrowLeft aria-hidden className="size-4" /> Students
        </Link>
        <StudentQuickJump
          currentStudentId={student.id}
          label="Switch to another student"
          mode="trigger"
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h1 className="font-editorial text-[36px] leading-tight sm:text-[44px]">
            {student.displayName}
          </h1>
          <p className="text-sm text-fg-2">
            @{student.mentionHandle}
            {student.classGroupName && ` · ${student.classGroupName}`}
            {student.schoolLocalId && ` · Local ID ${student.schoolLocalId}`}
          </p>
        </div>
        <div className="flex max-w-full flex-wrap items-center gap-x-4 gap-y-1 max-sm:w-full max-sm:justify-between">
          <button
            type="button"
            className="focus-ring inline-flex min-h-11 items-center gap-1 rounded-md text-sm font-medium text-fg-2 hover:text-fg hover:underline"
            aria-expanded={reportsOpen}
            aria-controls="student-reports"
            onClick={() => setReportsOpen(!reportsOpen)}
          >
            Reports &amp; export
            <ChevronDown aria-hidden className={`size-4 ${reportsOpen ? "rotate-180" : ""}`} />
          </button>
          <Button
            type="button"
            aria-haspopup="dialog"
            className="h-auto min-h-11 max-w-full rounded-full py-2 whitespace-normal lg:h-auto"
            onClick={onCapture}
          >
            <PenLine aria-hidden />
            <span>
              Capture{" "}
              <span className="max-sm:sr-only">for {firstName(student.displayName)}</span>
            </span>
          </Button>
        </div>
      </div>
      <div
        id="student-reports"
        hidden={!reportsOpen}
        className="plate mt-3 flex flex-wrap items-center justify-between gap-3 p-4"
      >
        <div className="text-sm leading-relaxed text-fg-2">
          <p className="font-semibold text-fg">
            Full history · {evidenceCount} {evidenceCount === 1 ? "observation" : "observations"}
          </p>
          {span ? <p>{span}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" className="rounded-full">
            <Link href={routes.studentReport(student.id)}>
              <Printer aria-hidden /> Print report
            </Link>
          </Button>
          <StudentEvidenceExportAction
            studentId={student.id}
            studentName={student.displayName}
            evidenceCount={evidenceCount}
          />
        </div>
      </div>
    </header>
  );
}

const StudentTimelineEvidenceItem = memo(function StudentTimelineEvidenceItem({ record }: StudentTimelineEvidenceItemProps) {
  return (
    <li className="relative pl-10">
      <EvidenceTypeMark
        label={record.evidenceType}
        className="absolute left-0 top-0 shadow-[0_0_0_4px_var(--base)]"
      />
      <article className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1 border-b border-line pb-5 sm:grid-cols-[4.5rem_minmax(0,1fr)] sm:gap-x-4">
        <time dateTime={record.evidenceDate} className="pt-1 text-sm font-semibold text-fg-2">
          {formatTimelineDate(record.evidenceDate)}
        </time>
        {record.evidenceType ? (
          <EvidenceClassification
            label={record.evidenceType}
            showMark={false}
          />
        ) : null}
        <div className="col-span-2 min-w-0 sm:col-span-1 sm:col-start-2 sm:flex sm:items-start sm:gap-4">
          <div className="min-w-0 flex-1 empty:hidden">
            <EvidenceRecordContent
              record={record}
              showStructuredSummary={false}
              showEvidenceType={false}
              showPhoto={false}
              presentation="journal"
              textClassName="max-w-[64ch] whitespace-pre-wrap"
            />
          </div>
          {record.hasPhoto ? (
            <EvidencePhoto
              evidenceId={record.id}
              evidenceDate={record.evidenceDate}
              width={record.photoWidth}
              height={record.photoHeight}
              presentation="work-sample"
              className={
                record.evidenceNote || record.summary
                  ? "mt-3 max-w-40! sm:mt-0 sm:max-w-32! [&_img]:max-h-32"
                  : ""
              }
            />
          ) : null}
        </div>
      </article>
    </li>
  );
});

function StudentTimelineEmptyState({
  student,
  onCapture,
}: {
  student: StudentTimelineStudentRecord;
  onCapture: OpenCapture;
}) {
  return (
    <div className="plate [overflow-wrap:anywhere] px-6 py-12 text-center text-[15px] leading-relaxed text-fg-2">
      <p className="font-display text-2xl font-semibold text-fg">No saved evidence yet.</p>
      <p className="mx-auto mt-2 max-w-[44ch]">
        Capture a note or photo for {student.displayName}. It will appear here after you
        approve it.
      </p>
      <Button
        type="button"
        variant="outline"
        aria-haspopup="dialog"
        className="mt-5 rounded-full"
        onClick={onCapture}
      >
        Write the first observation
      </Button>
    </div>
  );
}

function StudentTimelineNoMatches({
  onClear,
  isPending,
}: {
  onClear: () => void;
  isPending: boolean;
}) {
  return (
    <div className="plate px-6 py-12 text-center text-[15px] leading-relaxed text-fg-2">
      <p className="font-display text-2xl font-semibold text-fg">
        No evidence matches these filters.
      </p>
      <p className="mx-auto mt-2 max-w-[44ch]">
        Try another search or clear the filters to see all saved evidence.
      </p>
      <Button
        type="button"
        variant="outline"
        className="mt-5"
        onClick={onClear}
        disabled={isPending}
      >
        Clear search and filters
      </Button>
    </div>
  );
}

export function StudentTimelinePage({
  workspaceId,
  initialTimeline,
  capture,
}: StudentTimelinePageProps): ReactElement {
  const router = useRouter();
  const searchId = useId();
  const requestIdRef = useRef(0);
  const { student, summary, options } = initialTimeline;
  const [results, setResults] = useState(initialTimeline.results);
  const [appliedFilters, setAppliedFilters] = useState(EMPTY_TIMELINE_FILTERS);
  const [pendingAction, setPendingAction] = useState<TimelineAction | null>(null);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draftQuery, setDraftQuery] = useState("");
  const [draftFilters, setDraftFilters] = useState(() =>
    filterDraftFrom(EMPTY_TIMELINE_FILTERS)
  );
  const [localDateError, setLocalDateError] = useState<string | null>(null);
  const [resultsAnnouncement, setResultsAnnouncement] = useState("");
  const isPending = pendingAction !== null;
  const { openCapture, captureDialog } = useStudentCapture({
    workspaceId,
    student: { ...student, classGroupName: student.classGroupName ?? null },
    ...capture,
    isPageBusy: isPending,
    onSaved: () =>
      void loadTimeline({ ...appliedFilters, page: results.page }, "saved"),
  });
  const filtered = hasStudentTimelineFilters(appliedFilters);
  // A save answers with fresh data for this page. Showing it at once keeps the
  // list in step with the count, even if the request that follows is lost.
  const [shownTimeline, setShownTimeline] = useState(initialTimeline);
  if (shownTimeline !== initialTimeline) {
    setShownTimeline(initialTimeline);
    if (!filtered && results.page === 1) {
      setResults(initialTimeline.results);
      // Nobody asked for it, so the focus stays where the teacher is.
      setResultsAnnouncement("");
    }
  }
  const groups = useMemo(() => groupByMonth(results.records), [results.records]);
  const hasAppliedFieldFilters = hasStudentTimelineFilters({ ...appliedFilters, query: "" });

  const fieldsChanged =
    Boolean(draftDateError(draftFilters.from, draftFilters.to)) ||
    studentTimelineFiltersKey(filtersFromDraft(draftFilters, "")) !==
      studentTimelineFiltersKey({ ...appliedFilters, query: "" });
  const appliedLabels = [
    appliedFilters.query && `“${appliedFilters.query}”`,
    appliedFilters.evidenceType,
    appliedFilters.topic,
    appliedFilters.tags.map((tag) => `#${tag}`).join(" or "),
    appliedFilters.from && `From ${appliedFilters.from}`,
    appliedFilters.to && `To ${appliedFilters.to}`,
  ].filter(Boolean);

  useEffect(
    () => () => {
      requestIdRef.current += 1;
    },
    []
  );

  useEffect(() => {
    if (resultsAnnouncement) document.getElementById(EVIDENCE_HEADING_ID)?.focus();
  }, [results, resultsAnnouncement]);

  async function loadTimeline(
    input: StudentTimelineInput,
    action: TimelineAction
  ): Promise<void> {
    const requestId = ++requestIdRef.current;
    setPendingAction(action);
    setQueryError(null);

    try {
      // The records loaded with the page do not have what was just saved.
      const result =
        (action === "saved" ? null : filterLoadedTimeline(initialTimeline, input)) ??
        await queryStudentTimeline({ studentId: student.id, input });
      if (requestId !== requestIdRef.current) return;

      if (!result.success) {
        setQueryError(result.error);
        return;
      }

      setResults(result.timeline.results);
      setAppliedFilters(result.appliedFilters);
      if (action === "saved") {
        // Nobody asked for new results, so focus and unapplied edits stay put.
        setResultsAnnouncement("");
        return;
      }
      if (action !== "page" && action !== "filters") setDraftQuery(result.appliedFilters.query);
      // Search and paging use applied fields while the drawer retains any edits.
      if (action !== "search" && action !== "page") {
        setDraftFilters(filterDraftFrom(result.appliedFilters));
        setLocalDateError(null);
        setFiltersOpen(false);
      }
      const { totalMatches, page } = result.timeline.results;
      const label = resultCountLabel(
        totalMatches,
        hasStudentTimelineFilters(result.appliedFilters)
      );
      setResultsAnnouncement(`${label}. Page ${page}.`);
    } catch {
      if (requestId === requestIdRef.current) setQueryError(TIMELINE_QUERY_ERROR);
    } finally {
      if (requestId === requestIdRef.current) setPendingAction(null);
    }
  }

  function handleSearch(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void loadTimeline({ ...appliedFilters, page: 1, query: draftQuery }, "search");
  }

  function handleApplyFilters(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const error = draftDateError(draftFilters.from, draftFilters.to);
    setLocalDateError(error);
    if (error) return;

    void loadTimeline(
      { page: 1, ...filtersFromDraft(draftFilters, appliedFilters.query) },
      "filters"
    );
  }

  function handleClear(): void {
    void loadTimeline(EMPTY_TIMELINE_FILTERS, "clear");
  }

  function printResults(): void {
    try {
      saveStudentReportFilterHandoff(
        window.sessionStorage,
        workspaceId,
        student.id,
        appliedFilters
      );
    } catch {
      // Accessing the storage property itself can fail.
    }
    router.push(routes.studentReport(student.id));
  }

  function renderPager(placement: "heading" | "footer") {
    if (!results.hasNewer && !results.hasOlder) return null;
    const compact = placement === "heading";

    return (
      <nav
        aria-label={
          compact ? "Timeline pages by Evidence heading" : "Timeline pages after evidence"
        }
        className={`flex flex-wrap items-center gap-2 ${compact ? "justify-end" : "mt-6 justify-between border-t border-line pt-4"}`}
      >
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!results.hasNewer || isPending}
          aria-label={compact ? "Newer timeline evidence" : undefined}
          onClick={() =>
            void loadTimeline({ ...appliedFilters, page: results.page - 1 }, "page")
          }
        >
          {compact ? "Newer" : "Newer evidence"}
        </Button>
        <span className="label text-fg-3">Page {results.page}</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!results.hasOlder || isPending}
          aria-label={compact ? "Older timeline evidence" : undefined}
          onClick={() =>
            void loadTimeline({ ...appliedFilters, page: results.page + 1 }, "page")
          }
        >
          {compact ? "Older" : "Older evidence"}
        </Button>
      </nav>
    );
  }

  const retrieval = (
    <>
      <section aria-labelledby="timeline-find-heading" className="mb-4">
        <h2 id="timeline-find-heading" className="sr-only">
          Find in this timeline
        </h2>
        <div className="flex items-center gap-2 rounded-xl bg-fg p-2">
          <form onSubmit={handleSearch} role="search" className="min-w-0 flex-1">
            <label htmlFor={searchId} className="sr-only">
              Search this timeline
            </label>
            <div className="flex min-w-0 gap-2">
              <div className="relative min-w-0 flex-1">
                <input
                  id={searchId}
                  type="search"
                  autoComplete="off"
                  maxLength={INPUT_LIMITS.evidenceSearch}
                  value={draftQuery}
                  onChange={(event) => setDraftQuery(event.target.value)}
                  placeholder="Search evidence"
                  className="field bg-plate! sm:pl-9!"
                />
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 hidden size-4 -translate-y-1/2 text-fg-3 sm:block"
                />
              </div>
              <Button
                type="submit"
                variant="solid"
                size="sm"
                className="h-11! px-2.5 hover:bg-white/15 max-sm:w-11 lg:h-10!"
                disabled={isPending}
              >
                <Search aria-hidden className="size-4 sm:hidden" />
                <span className="max-sm:sr-only">
                  {pendingAction === "search" ? "Searching…" : "Search"}
                </span>
              </Button>
            </div>
          </form>
          <button
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="student-timeline-filters"
            onClick={() => setFiltersOpen((open) => !open)}
            aria-label={hasAppliedFieldFilters ? "Filters, applied" : "Filters"}
            className="focus-ring flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-md border border-white/25 px-3 text-sm font-semibold text-[color:var(--base)] hover:bg-white/10 aria-expanded:bg-live-bright aria-expanded:text-live-fg lg:min-h-10"
          >
            <SlidersHorizontal aria-hidden className="size-4" />
            <span className="max-[380px]:hidden">Filters</span>
            {hasAppliedFieldFilters && (
              <span aria-hidden className="size-1.5 rounded-full bg-current" />
            )}
          </button>
        </div>

        {filtersOpen ? (
          <form
            id="student-timeline-filters"
            aria-label="Filter this timeline"
            onSubmit={handleApplyFilters}
            className="plate mt-3 p-4 sm:p-5"
          >
            {summary.topTags.length > 0 ? (
              <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-line pb-4">
                <span className="label mr-1 text-fg-2">Quick filters</span>
                {summary.topTags.map(({ tag, count }) => (
                  <button
                    key={tag}
                    type="button"
                    disabled={isPending}
                    onClick={() => void loadTimeline({ page: 1, query: "", tags: [tag] }, "tag")}
                    aria-label={`Show ${count} ${count === 1 ? "observation" : "observations"} tagged ${tag}`}
                    className="focus-ring min-h-10 max-w-full rounded-md bg-well px-3 py-1 text-left text-sm text-fg-2 hover:text-fg disabled:opacity-50 [overflow-wrap:anywhere] lg:min-h-8"
                  >
                    #{tag} ({count})
                  </button>
                ))}
              </div>
            ) : null}
            <StudentEvidenceFilterFields
              draft={draftFilters}
              onChange={(draft) => {
                setDraftFilters(draft);
                setLocalDateError(null);
              }}
              options={options}
              dateError={localDateError}
            />
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
              <p className="text-[13px] leading-relaxed text-fg-2">
                Selected tags match any one tag. Dates use this device&apos;s timezone.
              </p>
              <Button type="submit" className="rounded-full" disabled={isPending}>
                {pendingAction === "filters" ? "Applying…" : "Apply filters"}
              </Button>
            </div>
          </form>
        ) : null}

        {fieldsChanged ? (
          <div className="mt-2 flex flex-wrap items-center gap-x-3 rounded-md bg-live-soft px-3 py-1.5 text-sm">
            <span>Filter changes haven’t been applied.</span>
            <Button
              type="button"
              size="sm"
              variant="link"
              disabled={isPending}
              onClick={() => {
                setDraftFilters(filterDraftFrom(appliedFilters));
                setLocalDateError(null);
              }}
            >
              Undo changes
            </Button>
          </div>
        ) : null}

        {queryError ? (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger"
          >
            {queryError}
          </div>
        ) : null}
      </section>

      <section aria-labelledby={EVIDENCE_HEADING_ID}>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-fg pb-3">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <h2
              id={EVIDENCE_HEADING_ID}
              tabIndex={-1}
              className="scroll-mt-4 font-display lg:scroll-mt-24 text-2xl font-semibold text-fg outline-none focus-visible:ring-2 focus-visible:ring-fg focus-visible:ring-offset-2 focus-visible:ring-offset-base"
            >
              Evidence
            </h2>
            <p className="text-sm text-fg-2">
              {isPending ? "Updating…" : filtered ? (
                `${results.totalMatches} of ${summary.totalEvidenceCount} ${summary.totalEvidenceCount === 1 ? "observation" : "observations"}`
              ) : (
                <>
                  {summary.totalEvidenceCount} {summary.totalEvidenceCount === 1 ? "observation" : "observations"}
                  {summary.followUpCount > 0 && (
                    <> · {summary.followUpCount} {summary.followUpCount === 1 ? "follow-up" : "follow-ups"}</>
                  )}
                  {summary.lastEvidenceDate && (
                    <> · Last noted <RelativeDay value={summary.lastEvidenceDate} /></>
                  )}
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 empty:hidden">
            {filtered && results.totalMatches > 0 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isPending}
                onClick={printResults}
              >
                <Printer aria-hidden="true" />
                Print these results
              </Button>
            ) : null}
            {renderPager("heading")}
          </div>
        </div>

        {filtered ? (
          <div className="flex flex-wrap items-center gap-2 border-b border-line py-2 text-sm">
            <span className="label text-fg-2">Applied filters</span>
            {appliedLabels.map((label, index) => (
              <span
                key={index}
                className="rounded-md bg-well px-2.5 py-1.5 [overflow-wrap:anywhere]"
              >
                {label}
              </span>
            ))}
            <Button
              type="button"
              variant="link"
              size="sm"
              className="ml-auto"
              onClick={handleClear}
              disabled={isPending}
            >
              Clear
            </Button>
          </div>
        ) : null}
        <div className="min-w-0" aria-busy={isPending}>
          {results.totalMatches === 0 ? (
            <div className="mt-4">
              <StudentTimelineNoMatches onClear={handleClear} isPending={isPending} />
            </div>
          ) : (
            <ol>
              {groups.map((group) => (
                <li key={group.key} className="pt-3">
                  <h3 className="sticky top-[env(safe-area-inset-top)] z-10 bg-base py-2 font-display text-lg font-semibold lg:top-[calc(4rem+1px)]">
                    {group.label}
                  </h3>
                  <ol className="trace mt-2 space-y-5 [--trace-x:0.8125rem]">
                    {group.records.map((record) => (
                      <StudentTimelineEvidenceItem key={record.id} record={record} />
                    ))}
                  </ol>
                </li>
              ))}
            </ol>
          )}
          {renderPager("footer")}
        </div>
      </section>
    </>
  );

  return (
    <div className="mx-auto w-full max-w-[880px] px-4 py-4 sm:px-6 lg:px-8 lg:py-6">
      <StudentProfileHeader
        student={student}
        summary={summary}
        onCapture={openCapture}
      />
      <p className="sr-only" role="status" aria-live="polite">
        {isPending ? "Updating evidence…" : resultsAnnouncement}
      </p>
      {summary.totalEvidenceCount === 0 ||
      (!filtered && results.totalMatches === 0) ? (
        <section aria-labelledby={EVIDENCE_HEADING_ID}>
          <div className="mb-2 border-b border-line pb-3">
            <h2
              id={EVIDENCE_HEADING_ID}
              tabIndex={-1}
              className="font-display text-2xl font-semibold text-fg"
            >
              Evidence
            </h2>
          </div>
          <div className="mt-4">
            <StudentTimelineEmptyState student={student} onCapture={openCapture} />
          </div>
        </section>
      ) : (
        retrieval
      )}
      {captureDialog}
    </div>
  );
}
