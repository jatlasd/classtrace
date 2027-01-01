"use client";

import Link from "next/link";
import {
  useEffect,
  useMemo,
  useRef,
  type MouseEvent,
  type ReactElement,
} from "react";
import { ArrowLeft, PenLine, Printer } from "lucide-react";
import { runExploreEvidenceQuery } from "@/actions/explore-evidence";
import {
  EvidenceClassification,
  EvidenceTypeMark,
} from "@/components/evidence/evidence-classification";
import { EvidencePhoto } from "@/components/evidence/evidence-photo";
import { EvidenceRecordContent } from "@/components/evidence/evidence-record-content";
import { RelativeDay } from "@/components/evidence/relative-day";
import { useEvidenceDeletion } from "@/components/evidence/use-evidence-deletion";
import { ExploreFilters } from "@/components/explore/explore-filters";
import { ResultPagination } from "@/components/explore/explore-results";
import { useEvidenceSearch } from "@/components/explore/use-evidence-search";
import { studentFilterOptions } from "@/components/students/student-filter-options";
import { StudentQuickJump } from "@/components/students/student-quick-jump";
import { useStudentCapture } from "@/components/students/use-student-capture";
import { Button } from "@/components/ui/button";
import { searchWords } from "@/lib/evidence/evidence-text-search";
import { exploreDateContext } from "@/lib/evidence/explore-dates";
import {
  studentEvidenceQuery,
  type ExploreQueryActionResult,
  type ExploreQueryResults,
} from "@/lib/evidence/explore-evidence-contract";
import {
  forgetSearch,
  recallSearch,
  rememberSearch,
} from "@/lib/evidence/remembered-search";
import type { SavedEvidenceRecord } from "@/lib/evidence/saved-evidence-record";
import type {
  OverviewStudent,
  StudentEvidenceOverview,
} from "@/lib/evidence/student-evidence-overview";
import { routes } from "@/lib/routes";
import type { StudentCaptureSettings } from "@/lib/students/student-capture-settings";

const EVIDENCE_HEADING_ID = "student-evidence-heading";
/** Fewer than this are quicker to read than to search. */
const SEARCHABLE_COUNT = 4;

type StudentTimelinePageProps = {
  workspaceId: string;
  overview: StudentEvidenceOverview;
  initialResults: ExploreQueryResults;
  capture: StudentCaptureSettings;
};

type OpenCapture = (event: MouseEvent<HTMLButtonElement>) => void;

function formatDay(value: string, options: Intl.DateTimeFormatOptions): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Recently"
    : new Intl.DateTimeFormat("en", options).format(date);
}

function groupByMonth(records: SavedEvidenceRecord[]) {
  const groups: { label: string; records: SavedEvidenceRecord[] }[] = [];
  for (const record of records) {
    const label = formatDay(record.evidenceDate, {
      month: "long",
      year: "numeric",
    });
    const group = groups.at(-1);
    if (group?.label === label) group.records.push(record);
    else groups.push({ label, records: [record] });
  }
  return groups;
}

const observations = (count: number) =>
  `${count} ${count === 1 ? "observation" : "observations"}`;

function firstName(displayName: string): string {
  return displayName.trim().split(/\s+/)[0] || displayName;
}

function StudentHeader({
  student,
  hasEvidence,
  onPrint,
  onCapture,
}: {
  student: OverviewStudent;
  hasEvidence: boolean;
  onPrint: () => void;
  onCapture: OpenCapture;
}) {
  return (
    <header className="mb-5 [overflow-wrap:anywhere]">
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
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h1 className="font-editorial text-[36px] leading-tight sm:text-[46px]">
            {student.displayName}
          </h1>
          <p className="mt-0.5 flex flex-wrap gap-x-4 text-[15px] text-fg-2">
            {student.classGroupName ? (
              <span>{student.classGroupName}</span>
            ) : null}
            <span>@{student.mentionHandle}</span>
            {student.schoolLocalId ? (
              <span>Local ID {student.schoolLocalId}</span>
            ) : null}
          </p>
        </div>
        <div className="flex max-w-full flex-wrap items-center gap-2 max-sm:w-full max-sm:flex-row-reverse max-sm:justify-end">
          {hasEvidence ? (
            <Button asChild variant="outline" className="rounded-full lg:h-11">
              <Link href={routes.studentReport(student.id)} onClick={onPrint}>
                <Printer aria-hidden />
                <span>
                  Print <span className="max-sm:sr-only">or export</span>
                </span>
              </Link>
            </Button>
          ) : null}
          <Button
            type="button"
            aria-haspopup="dialog"
            className="h-auto min-h-11 max-w-full rounded-full py-2 whitespace-normal lg:h-auto"
            onClick={onCapture}
          >
            <PenLine aria-hidden />
            <span>Capture for {firstName(student.displayName)}</span>
          </Button>
        </div>
      </div>
    </header>
  );
}

function TimelineItem({
  record,
  studentName,
  highlight,
  onDeleted,
}: {
  record: SavedEvidenceRecord;
  studentName: string;
  highlight: string[];
  onDeleted: () => void;
}) {
  const day = formatDay(record.evidenceDate, { month: "short", day: "numeric" });
  const { deleteButton, deleteConfirmation } = useEvidenceDeletion({
    evidenceId: record.id,
    hasPhoto: record.hasPhoto,
    label: `evidence for ${studentName} from ${day}`,
    onDeleted,
  });

  return (
    <li className="group/row relative pl-10">
      <EvidenceTypeMark
        label={record.evidenceType}
        className="absolute left-0 top-0 shadow-[0_0_0_4px_var(--base)]"
      />
      <article className="border-b border-line pb-5">
        <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1 sm:grid-cols-[5.5rem_minmax(0,1fr)_auto] sm:gap-x-4">
          <time
            dateTime={record.evidenceDate}
            className="pt-1 text-sm font-semibold text-fg"
          >
            {day}
            <span className="ml-1.5 font-normal text-fg-2">
              {formatDay(record.evidenceDate, { weekday: "short" })}
            </span>
          </time>
          {record.evidenceType ? (
            <EvidenceClassification
              label={record.evidenceType}
              showMark={false}
            />
          ) : (
            <span />
          )}
          <div className="-my-2 -mr-2 self-start">{deleteButton}</div>
          <div className="col-span-3 min-w-0 sm:col-span-2 sm:col-start-2 sm:flex sm:items-start sm:gap-4">
            <div className="min-w-0 flex-1 empty:hidden">
              <EvidenceRecordContent
                record={record}
                showStructuredSummary={false}
                showEvidenceType={false}
                showPhoto={false}
                presentation="journal"
                textClassName="max-w-[64ch] whitespace-pre-wrap"
                highlight={highlight}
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
        </div>
        {deleteConfirmation}
      </article>
    </li>
  );
}

export function StudentTimelinePage({
  workspaceId,
  overview,
  initialResults,
  capture,
}: StudentTimelinePageProps): ReactElement {
  const { student, evidenceCount } = overview;
  const everything = useMemo(
    () => studentEvidenceQuery(student.id),
    [student.id]
  );
  const options = useMemo(() => studentFilterOptions(overview), [overview]);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const search = useEvidenceSearch<ExploreQueryResults>({
    everything,
    initialResults,
    startWith: recallSearch(workspaceId, student.id),
    run: (query, page): Promise<ExploreQueryActionResult> =>
      runExploreEvidenceQuery({
        query,
        page,
        dateContext: exploreDateContext(query.date),
      }),
  });
  const { query, found, isSearching, failure } = search;
  const { results } = found;
  const records = results.view === "evidence" ? results.records : [];
  const matches = results.counts.evidence;
  const isNarrowed = JSON.stringify(query) !== JSON.stringify(everything);
  const foundAll = JSON.stringify(found.query) === JSON.stringify(everything);
  const highlight = searchWords(found.query.text);

  // The report hands its search back. Coming from anywhere else starts fresh.
  useEffect(
    () => forgetSearch(workspaceId, student.id),
    [student.id, workspaceId]
  );

  const { openCapture, captureDialog } = useStudentCapture({
    workspaceId,
    student: { ...student, classGroupName: student.classGroupName ?? null },
    ...capture,
    isPageBusy: isSearching,
    onSaved: () => void search.refresh(),
  });

  function clear(): void {
    search.change(everything);
    // The button that was pressed is about to go.
    headingRef.current?.focus({ preventScroll: true });
  }

  async function goToPage(page: number): Promise<void> {
    await search.goToPage(page);
    headingRef.current?.focus();
  }

  return (
    <div className="mx-auto w-full max-w-[880px] px-4 py-4 sm:px-6 lg:px-8 lg:py-6">
      <StudentHeader
        student={student}
        hasEvidence={evidenceCount > 0}
        onPrint={() => rememberSearch(found.query, workspaceId, student.id)}
        onCapture={openCapture}
      />

      {evidenceCount === 0 ? (
        <section
          aria-labelledby={EVIDENCE_HEADING_ID}
          className="plate rounded-3xl p-6 [overflow-wrap:anywhere] sm:p-9"
        >
          <h2
            id={EVIDENCE_HEADING_ID}
            className="font-display text-2xl font-semibold"
          >
            No saved evidence yet.
          </h2>
          <p className="mt-2 max-w-[52ch] text-[15px] leading-relaxed text-fg-2">
            Capture a note or photo for {student.displayName}. It appears here
            once you approve it.
          </p>
        </section>
      ) : (
        <>
          {evidenceCount >= SEARCHABLE_COUNT || isNarrowed ? (
            <ExploreFilters
              query={query}
              options={options}
              label={`Search evidence for ${student.displayName}`}
              placeholder={`Search ${firstName(student.displayName)}’s evidence`}
              onType={search.type}
              onChange={search.change}
            />
          ) : null}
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

          <section aria-labelledby={EVIDENCE_HEADING_ID} aria-busy={isSearching}>
            <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 border-b-2 border-fg">
              <h2
                ref={headingRef}
                id={EVIDENCE_HEADING_ID}
                tabIndex={-1}
                className="focus-ring scroll-mt-4 rounded-sm font-display text-xl font-semibold lg:scroll-mt-24"
              >
                {foundAll
                  ? observations(evidenceCount)
                  : `${matches} of ${observations(evidenceCount)}`}
              </h2>
              {isNarrowed ? (
                <button
                  type="button"
                  onClick={clear}
                  className="focus-ring min-h-11 shrink-0 rounded-sm text-sm font-semibold text-fg-2 underline decoration-line-2 underline-offset-4 hover:text-fg hover:decoration-fg"
                >
                  Clear all
                </button>
              ) : overview.lastEvidenceDate ? (
                <p className="text-sm text-fg-2">
                  Last one <RelativeDay value={overview.lastEvidenceDate} />
                </p>
              ) : null}
            </div>
            <p role="status" className="sr-only">
              {isSearching || foundAll
                ? ""
                : `${matches} of ${observations(evidenceCount)} found.`}
            </p>

            <div
              className={`transition-opacity duration-150 motion-reduce:transition-none ${isSearching ? "opacity-50" : ""}`}
            >
              {matches === 0 && !foundAll ? (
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
              ) : (
                <ol>
                  {groupByMonth(records).map((group) => (
                    <li key={group.label} className="pt-3">
                      <h3 className="sticky top-[env(safe-area-inset-top)] z-10 bg-base py-2 font-display text-lg font-semibold lg:top-[calc(4rem+1px)]">
                        {group.label}
                      </h3>
                      <ol className="trace mt-2 space-y-5 [--trace-x:0.8125rem]">
                        {group.records.map((record) => (
                          <TimelineItem
                            key={record.id}
                            record={record}
                            studentName={student.displayName}
                            highlight={highlight}
                            onDeleted={() => {
                              headingRef.current?.focus({ preventScroll: true });
                              void search.refresh();
                            }}
                          />
                        ))}
                      </ol>
                    </li>
                  ))}
                </ol>
              )}
              <ResultPagination
                page={found.page}
                hasNewer={results.hasNewer}
                hasOlder={results.hasOlder}
                pending={isSearching}
                onPage={(page) => void goToPage(page)}
                label="Evidence pages"
                chronological
              />
            </div>
          </section>
        </>
      )}
      {captureDialog}
    </div>
  );
}
