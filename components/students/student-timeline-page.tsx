"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactElement,
} from "react";
import { PenLine, Printer, Search, SlidersHorizontal } from "lucide-react";
import { queryStudentTimeline } from "@/actions/evidence";
import { EvidenceRecordContent } from "@/components/evidence/evidence-record-content";
import { RelativeDay } from "@/components/evidence/relative-day";
import { StudentEvidenceExportAction } from "@/components/students/student-evidence-export-action";
import {
  draftDateError,
  filterDraftFrom,
  filtersFromDraft,
  StudentEvidenceFilterFields,
} from "@/components/students/student-evidence-filter-fields";
import { StudentQuickJump } from "@/components/students/student-quick-jump";
import { Button } from "@/components/ui/button";
import type {
  StudentTimelineEvidenceRecord,
  StudentTimelineResult,
  StudentTimelineStudentRecord,
} from "@/lib/evidence/student-timeline-records";
import {
  hasStudentTimelineFilters,
  type StudentTimelineInput,
} from "@/lib/evidence/student-timeline-query";
import { saveStudentReportFilterHandoff } from "@/lib/evidence/student-report-filter-handoff";
import { routes } from "@/lib/routes";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

type StudentTimelinePageProps = {
  workspaceId: string;
  initialTimeline: StudentTimelineResult;
};

type StudentTimelineEvidenceItemProps = {
  record: StudentTimelineEvidenceRecord;
};

type TimelineAction = "search" | "filters" | "tag" | "clear" | "page";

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

function groupByMonth(records: StudentTimelineEvidenceRecord[]) {
  const groups: {
    key: string;
    label: string;
    records: StudentTimelineEvidenceRecord[];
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
}: {
  student: StudentTimelineStudentRecord;
  summary: StudentTimelineResult["summary"];
}) {
  const evidenceCount = summary.totalEvidenceCount;
  const span = describeSpan(summary);

  return (
    <header className="mb-8">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <Link
          href={routes.roster}
          className="label rounded-full text-fg-2 underline decoration-line-2 underline-offset-4 outline-none transition-colors hover:text-fg hover:decoration-fg focus-visible:ring-2 focus-visible:ring-live-bright focus-visible:ring-offset-2 focus-visible:ring-offset-base"
        >
          Students
        </Link>
        {student.classGroupName ? (
          <>
            <span aria-hidden="true" className="label text-fg-3">/</span>
            <span className="label text-fg-2">{student.classGroupName}</span>
          </>
        ) : null}
      </div>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <h1 className="min-w-0 break-words font-display text-[clamp(2.5rem,6vw,4rem)] font-semibold leading-[0.95] text-fg [overflow-wrap:anywhere]">
          {student.displayName}
        </h1>
        <Button asChild className="rounded-full">
          <Link href={routes.captureForStudent(student.id)}>
            <PenLine aria-hidden="true" />
            Capture for {firstName(student.displayName)}
          </Link>
        </Button>
      </div>
      <p className="mt-4 text-[15px] leading-relaxed text-fg-2">
        {evidenceCount === 0 ? (
          <>Nothing saved yet for @{student.mentionHandle}.</>
        ) : (
          <>
            <span className="font-semibold text-fg">{evidenceCount}</span>{" "}
            saved {evidenceCount === 1 ? "observation" : "observations"}
            {span ? <>, {span}</> : null}
            {summary.lastEvidenceDate ? (
              <>
                <span aria-hidden="true"> · </span>
                last noted{" "}
                <RelativeDay value={summary.lastEvidenceDate} className="text-fg" />
              </>
            ) : null}
            {student.schoolLocalId ? (
              <span className="text-fg-3">
                <span aria-hidden="true"> · </span>
                Local ID {student.schoolLocalId}
              </span>
            ) : null}
          </>
        )}
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <Button asChild variant="outline" size="sm">
          <Link href={routes.studentReport(student.id)}>
            <Printer aria-hidden="true" />
            Print report
          </Link>
        </Button>
        <StudentEvidenceExportAction
          studentId={student.id}
          studentName={student.displayName}
          evidenceCount={evidenceCount}
        />
        <div className="relative">
          <StudentQuickJump
            currentStudentId={student.id}
            label="Switch to another student"
            mode="trigger"
          />
        </div>
      </div>
    </header>
  );
}

function StudentEvidenceSummary({
  summary,
  isPending,
  onTag,
}: {
  summary: StudentTimelineResult["summary"];
  isPending: boolean;
  onTag: (tag: string) => void;
}) {
  if (summary.followUpCount === 0 && summary.topTags.length === 0) {
    return null;
  }

  return (
    <dl className="mb-8 grid gap-x-8 gap-y-4 border-y border-line py-4 sm:grid-cols-[auto_1fr]">
      {summary.followUpCount > 0 ? (
        <div>
          <dt className="label text-fg-3">Follow-ups noted</dt>
          <dd className="mt-1 flex items-center gap-2 text-[15px] text-fg">
            <span aria-hidden="true" className="h-4 w-0.5 rounded-full bg-live-bright" />
            <span>
              <span className="font-semibold tabular-nums">{summary.followUpCount}</span>{" "}
              {summary.followUpCount === 1 ? "observation" : "observations"}
            </span>
          </dd>
        </div>
      ) : null}
      {summary.topTags.length > 0 ? (
        <div className="min-w-0">
          <dt className="label text-fg-3">Most noted</dt>
          <dd className="mt-1">
            <ul className="flex flex-wrap gap-1.5">
              {summary.topTags.map(({ tag, count }) => (
                <li key={tag}>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => onTag(tag)}
                    aria-label={`Show ${count} ${count === 1 ? "observation" : "observations"} tagged ${tag}`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-plate px-3 font-mono text-[13px] text-fg-2 outline-none transition-colors hover:border-line-2 hover:text-fg focus-visible:ring-2 focus-visible:ring-live-bright focus-visible:ring-offset-2 focus-visible:ring-offset-base disabled:opacity-50"
                  >
                    #{tag}
                    <span className="tabular-nums text-fg-3">{count}</span>
                  </button>
                </li>
              ))}
            </ul>
          </dd>
        </div>
      ) : null}
    </dl>
  );
}

function StudentTimelineEvidenceItem({
  record,
}: StudentTimelineEvidenceItemProps) {
  return (
    <li className="trace-node py-4 pl-7">
      <article className="min-w-0">
        <time
          dateTime={record.evidenceDate}
          className="text-[13px] font-semibold text-fg-2"
        >
          {formatTimelineDate(record.evidenceDate)}
        </time>
        <EvidenceRecordContent
          record={record}
          showStructuredSummary={false}
          compact
          textClassName="mt-1.5 max-w-[70ch]"
        />
      </article>
    </li>
  );
}

function StudentTimelineEmptyState({
  student,
}: {
  student: StudentTimelineStudentRecord;
}) {
  return (
    <div className="rounded-xl border border-dashed border-line-2 px-6 py-12 text-center text-[15px] leading-relaxed text-fg-2">
      <p className="font-display text-2xl font-semibold text-fg">
        No saved evidence yet.
      </p>
      <p className="mx-auto mt-2 max-w-[44ch]">
        Write one sentence about {student.displayName}, approve it, and their
        trace starts here.
      </p>
      <Button asChild variant="outline" className="mt-5 rounded-full">
        <Link href={routes.captureForStudent(student.id)}>
          Write the first observation
        </Link>
      </Button>
    </div>
  );
}

function StudentTimelineNoMatches({ onClear, isPending }: { onClear: () => void; isPending: boolean }) {
  return (
    <div className="rounded-lg border border-dashed border-line-2 px-6 py-12 text-center text-[15px] leading-relaxed text-fg-2">
      <p className="font-display text-2xl font-semibold text-fg">
        No evidence matches these filters.
      </p>
      <p className="mx-auto mt-2 max-w-[44ch]">
        Try different words, remove a filter, or clear the question to see the
        complete trace again.
      </p>
      <Button type="button" variant="outline" className="mt-5" onClick={onClear} disabled={isPending}>
        Clear search and filters
      </Button>
    </div>
  );
}

export function StudentTimelinePage({
  workspaceId,
  initialTimeline,
}: StudentTimelinePageProps): ReactElement {
  const router = useRouter();
  const searchId = useId();
  const requestIdRef = useRef(0);
  const [timeline, setTimeline] = useState(initialTimeline);
  const [appliedFilters, setAppliedFilters] = useState(EMPTY_TIMELINE_FILTERS);
  const [pendingAction, setPendingAction] = useState<TimelineAction | null>(null);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draftQuery, setDraftQuery] = useState("");
  const [draftFilters, setDraftFilters] = useState(() => filterDraftFrom(EMPTY_TIMELINE_FILTERS));
  const [localDateError, setLocalDateError] = useState<string | null>(null);
  const [resultsAnnouncement, setResultsAnnouncement] = useState("");
  const isPending = pendingAction !== null;
  const filtered = hasStudentTimelineFilters(appliedFilters);
  const { results } = timeline;
  const groups = groupByMonth(results.records);
  const hasAppliedFieldFilters = hasStudentTimelineFilters({ ...appliedFilters, query: "" });

  useEffect(() => () => {
    requestIdRef.current += 1;
  }, []);

  useEffect(() => {
    if (resultsAnnouncement) document.getElementById(EVIDENCE_HEADING_ID)?.focus();
  }, [timeline, resultsAnnouncement]);

  async function loadTimeline(input: StudentTimelineInput, action: TimelineAction): Promise<void> {
    const requestId = ++requestIdRef.current;
    setPendingAction(action);
    setQueryError(null);

    try {
      const result = await queryStudentTimeline({ studentId: timeline.student.id, input });
      if (requestId !== requestIdRef.current) return;

      if (!result.success) {
        setQueryError(result.error);
        return;
      }

      setTimeline(result.timeline);
      setAppliedFilters(result.appliedFilters);
      setDraftQuery(result.appliedFilters.query);
      // Search and paging use applied fields while the drawer retains any edits.
      if (action !== "search" && action !== "page") {
        setDraftFilters(filterDraftFrom(result.appliedFilters));
        setLocalDateError(null);
        setFiltersOpen(false);
      }
      const { totalMatches, page } = result.timeline.results;
      const label = resultCountLabel(totalMatches, hasStudentTimelineFilters(result.appliedFilters));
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

    void loadTimeline({ page: 1, ...filtersFromDraft(draftFilters, appliedFilters.query) }, "filters");
  }

  function handleClear(): void {
    void loadTimeline(EMPTY_TIMELINE_FILTERS, "clear");
  }

  function printResults(): void {
    try {
      saveStudentReportFilterHandoff(window.sessionStorage, workspaceId, timeline.student.id, appliedFilters);
    } catch {
      // Accessing the storage property itself can fail.
    }
    router.push(routes.studentReport(timeline.student.id));
  }

  function renderPager(placement: "heading" | "footer") {
    if (!results.hasNewer && !results.hasOlder) return null;
    const compact = placement === "heading";

    return (
      <nav
        aria-label={
          compact
            ? "Timeline pages by Evidence heading"
            : "Timeline pages after evidence"
        }
        className={`flex flex-wrap items-center gap-2 ${compact ? "justify-end" : "mt-6 justify-between border-t border-line pt-4"}`}
      >
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!results.hasNewer || isPending}
          aria-label={compact ? "Newer timeline evidence" : undefined}
          onClick={() => void loadTimeline({ ...appliedFilters, page: results.page - 1 }, "page")}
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
          onClick={() => void loadTimeline({ ...appliedFilters, page: results.page + 1 }, "page")}
        >
          {compact ? "Older" : "Older evidence"}
        </Button>
      </nav>
    );
  }

  const retrieval = (
    <>
      <section aria-labelledby="timeline-find-heading" className="mb-6">
        <h2 id="timeline-find-heading" className="sr-only">
          Find in this timeline
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={handleSearch} role="search" className="min-w-0 flex-1 basis-56">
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
                  placeholder={`Search ${timeline.student.displayName}'s evidence`}
                  className="field w-full rounded-full pl-9! text-sm"
                />
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-3"
                />
              </div>
              <Button
                type="submit"
                variant="solid"
                size="sm"
                className="h-11! rounded-full lg:h-10!"
                disabled={isPending}
              >
                {pendingAction === "search" ? "Searching…" : "Search"}
              </Button>
            </div>
          </form>
          <button
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="student-timeline-filters"
            onClick={() => setFiltersOpen((open) => !open)}
            aria-label={hasAppliedFieldFilters ? "Filters, applied" : "Filters"}
            className="flex h-11 items-center gap-2 rounded-full border border-line-2 px-3.5 text-sm font-semibold text-fg-2 outline-none transition-colors hover:bg-plate hover:text-fg aria-expanded:bg-plate aria-expanded:text-fg focus-visible:ring-2 focus-visible:ring-live-bright focus-visible:ring-offset-2 lg:h-10"
          >
            <SlidersHorizontal aria-hidden="true" className="size-4" />
            <span aria-hidden="true" className="max-sm:hidden">Filters</span>
            {hasAppliedFieldFilters ? (
              <span className="rounded-full bg-live-soft px-2 py-0.5 text-xs text-live">
                Applied
              </span>
            ) : null}
          </button>
          {filtered ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleClear}
              disabled={isPending}
            >
              Clear
            </Button>
          ) : null}
        </div>

        {filtersOpen ? (
          <form
            id="student-timeline-filters"
            aria-label="Filter this timeline"
            onSubmit={handleApplyFilters}
            className="well mt-3 p-4"
          >
            <StudentEvidenceFilterFields
              draft={draftFilters}
              onChange={(draft) => {
                setDraftFilters(draft);
                setLocalDateError(null);
              }}
              options={timeline.options}
              dateError={localDateError}
            />
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
              <p className="text-xs leading-relaxed text-fg-3">
                Selected tags match any one tag. Dates use this device&apos;s
                timezone.
              </p>
              <Button type="submit" size="sm" disabled={isPending}>
                {pendingAction === "filters" ? "Applying…" : "Apply filters"}
              </Button>
            </div>
          </form>
        ) : null}

        {queryError ? (
          <div role="alert" className="mt-3 rounded-lg border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger">
            {queryError}
          </div>
        ) : null}
      </section>

      <section aria-labelledby={EVIDENCE_HEADING_ID}>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
          <div>
            <h2
              id={EVIDENCE_HEADING_ID}
              tabIndex={-1}
              className="font-display text-xl font-semibold text-fg outline-none focus-visible:ring-2 focus-visible:ring-live-bright focus-visible:ring-offset-2 focus-visible:ring-offset-base"
            >
              Evidence
            </h2>
            <p className="label mt-1 text-fg-3">
              {resultCountLabel(results.totalMatches, filtered)}
              <span aria-hidden="true"> · </span>
              Newest first
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {filtered && results.totalMatches > 0 ? (
              <Button type="button" variant="outline" size="sm" disabled={isPending} onClick={printResults}>
                <Printer aria-hidden="true" />
                Print these results
              </Button>
            ) : null}
            {renderPager("heading")}
          </div>
        </div>

        <div className="min-w-0">
          {results.totalMatches === 0 ? (
            <div className="mt-4">
              <StudentTimelineNoMatches onClear={handleClear} isPending={isPending} />
            </div>
          ) : (
            <ol>
              {groups.map((group) => (
                <li key={group.key} className="pt-6">
                  <h3 className="label sticky top-[calc(3.5rem+1px)] z-10 lg:top-[calc(4rem+1px)] -mx-1 w-fit rounded-full bg-base/95 px-1 py-1 text-fg-2 backdrop-blur">
                    {group.label}
                  </h3>
                  <ol className="trace mt-1">
                    {group.records.map((record) => (
                      <StudentTimelineEvidenceItem
                        key={record.id}
                        record={record}
                      />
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
    <div className="mx-auto w-full max-w-[880px] px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <StudentProfileHeader
        student={timeline.student}
        summary={timeline.summary}
      />
      <StudentEvidenceSummary
        summary={timeline.summary}
        isPending={isPending}
        onTag={(tag) => {
          setFiltersOpen(false);
          void loadTimeline({ page: 1, query: "", tags: [tag] }, "tag");
        }}
      />
      <p className="sr-only" role="status" aria-live="polite">
        {resultsAnnouncement}
      </p>
      {timeline.summary.totalEvidenceCount === 0 ? (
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
            <StudentTimelineEmptyState student={timeline.student} />
          </div>
        </section>
      ) : (
        retrieval
      )}
    </div>
  );
}
