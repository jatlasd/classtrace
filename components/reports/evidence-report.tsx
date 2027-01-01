"use client";

import { useId, useMemo, useState, useSyncExternalStore } from "react";
import type { ReactElement, ReactNode } from "react";
import { Check, Printer } from "lucide-react";
import { EvidenceRecordContent } from "@/components/evidence/evidence-record-content";
import { BrandLockup } from "@/components/layout/brand-lockup";
import { Button } from "@/components/ui/button";
import { formatEvidenceCalendarDate } from "@/lib/evidence/evidence-calendar-date";
import {
  formatReportDateSpan,
  groupReportEvidence,
  hasReportFollowUp,
  summarizeReportEvidence,
  type EvidenceReportSummary,
  type EvidenceReportGroupMode,
  type ReportEvidenceRecord,
} from "@/lib/evidence/evidence-report-summary";
import { cn } from "@/lib/utils";

const REPORT_NAME = "Evidence report";

const STUDENT_GROUP_OPTION = { value: "student", label: "Student" } as const;

const GROUP_MODE_OPTIONS: { value: EvidenceReportGroupMode; label: string }[] = [
  { value: "date", label: "Date" },
  { value: "type", label: "Type" },
  { value: "topic", label: "Topic" },
];

const subscribe = () => () => {};

function useBrowserTimeZone(): string {
  return useSyncExternalStore(
    subscribe,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => "UTC"
  );
}

function useToday(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => new Date().toDateString(),
    () => null
  );
}

function cssString(value: string): string {
  const escaped = Array.from(value, (character) =>
    /[A-Za-z0-9 .,:-]/.test(character)
      ? character
      : `\\${character.codePointAt(0)!.toString(16)} `
  ).join("");
  return `"${escaped}"`;
}

function PrintedPageMargins({
  label,
}: {
  label: string;
}): ReactElement {
  // Chromium ignores overflow-wrap in page margins. Allow long names to wrap.
  const footer = label.replace(/\S{24}(?=\S)/gu, "$&\u200b");
  return (
    <style>{`@media print {
  @page {
    margin: 0.5in 0.5in 0.65in;
    @bottom-left {
      content: ${cssString(footer)};
      font-size: 8pt;
      color: #325959;
      width: 42%;
    }
    @bottom-center {
      content: "ClassTrace";
      font-size: 8pt;
      font-weight: 600;
      color: #325959;
    }
    @bottom-right {
      content: "Page " counter(page) " of " counter(pages);
      font-size: 8pt;
      color: #325959;
    }
  }
}`}</style>
  );
}

function PreparedDate({
  className,
}: {
  className?: string;
}): ReactElement | null {
  const today = useToday();

  if (!today) {
    return null;
  }

  return (
    <p className={className}>
      Prepared{" "}
      {new Intl.DateTimeFormat("en", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(new Date(today))}
    </p>
  );
}

function entryCountLabel(count: number): string {
  return `${count} ${count === 1 ? "entry" : "entries"}`;
}

function ReportCounts({ summary }: { summary: EvidenceReportSummary }) {
  const countLists = [
    { title: "Evidence type", counts: summary.evidenceTypes },
    { title: "Performance", counts: summary.performance },
    { title: "Behavior", counts: summary.behavior },
    { title: "Tags", counts: summary.tags },
  ].filter(({ counts }) => counts.length > 0);

  if (countLists.length === 0) return null;

  return (
    <section
      aria-labelledby="report-counts-heading"
      className="mt-8 break-inside-avoid border-t border-line-2 pt-4 print:mt-4 print:pt-2"
    >
      <h2
        id="report-counts-heading"
        className="mb-2 break-after-avoid font-display text-xl font-semibold text-fg print:text-[12pt]"
      >
        Entry counts
      </h2>
      <dl className="text-sm leading-relaxed print:text-[9.5pt]">
        {countLists.map(({ title, counts }) => (
          <div
            key={title}
            className="grid gap-x-4 py-0.5 sm:grid-cols-[8rem_1fr] print:grid-cols-[1.15in_1fr]"
          >
            <dt className="font-semibold text-fg-2">{title}</dt>
            <dd className="min-w-0 text-fg-2 [overflow-wrap:anywhere]">
              {counts.map(({ label, count }) => (
                <span key={label} className="mr-3 inline-block max-w-full">
                  {label}{"\u00a0"}
                  <strong className="font-semibold text-fg">({count})</strong>
                </span>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function ReportSummary({
  summary,
  followUps,
  totalCount,
  timeZone,
  showStudents,
}: {
  summary: EvidenceReportSummary;
  followUps: ReportEvidenceRecord[];
  totalCount: number;
  timeZone: string;
  showStudents: boolean;
}) {
  const { entryCount, photoCount, followUpCount, studentCount } = summary;
  const dateSpan =
    formatReportDateSpan(
      summary.firstEvidenceDate ? new Date(summary.firstEvidenceDate) : undefined,
      summary.lastEvidenceDate ? new Date(summary.lastEvidenceDate) : undefined,
      timeZone
    ) ?? "None";

  return (
    <section aria-label="Summary">
      <div className="flex break-inside-avoid flex-wrap items-baseline gap-x-5 gap-y-1 border-b border-line-2 py-2.5 text-sm text-fg-2 print:py-2 print:text-[10pt]">
        <span className="mr-auto font-semibold text-fg">{dateSpan}</span>
        {showStudents ? (
          <span>
            {studentCount} {studentCount === 1 ? "student" : "students"}
          </span>
        ) : null}
        <span className="font-semibold text-fg">
          <Check aria-hidden="true" className="mr-1 inline size-3.5" strokeWidth={2.5} />
          {entryCount} teacher-approved {entryCount === 1 ? "entry" : "entries"}
        </span>
        {entryCount < totalCount ? (
          <span>{totalCount - entryCount} left out</span>
        ) : null}
        {photoCount > 0 ? <span>{photoCount} with photo</span> : null}
        {followUpCount > 0 ? (
          <span>
            {followUpCount} {followUpCount === 1 ? "follow-up" : "follow-ups"}
          </span>
        ) : null}
      </div>

      {followUps.length > 0 ? (
        <div className="mt-5 border-l-2 border-fg pl-3 sm:pl-4 print:mt-4 print:pl-3">
          <h2 className="break-after-avoid font-display text-lg font-semibold print:text-[13pt]">
            Follow-ups
          </h2>
          <ol>
            {followUps.map((record, index) => (
              <li
                key={record.id}
                className="grid break-inside-avoid gap-x-4 border-b border-line py-2 text-sm last:border-b-0 sm:grid-cols-[8.5rem_minmax(0,1fr)] print:grid-cols-[1.5in_minmax(0,1fr)] print:gap-1 print:py-1 print:text-[11pt]"
              >
                <time
                  dateTime={record.evidenceDate}
                  className="font-semibold text-fg-2 print:text-[10pt] print:tracking-tight"
                >
                  {formatEvidenceCalendarDate(record.evidenceDate, timeZone)}
                </time>
                <span className="min-w-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                  {followUps.length > 1 ? (
                    <span className="font-semibold">{index + 1}. </span>
                  ) : null}
                  {showStudents && record.studentDisplayName ? (
                    <span className="font-semibold">
                      {record.studentDisplayName}:{" "}
                    </span>
                  ) : null}
                  {record.followUpNotes ?? "Follow-up flagged without a note."}
                </span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </section>
  );
}

function ReportEntry({
  record,
  included,
  showStudent,
  timeZone,
  studentClassName,
  followUpNumber,
  onIncludedChange,
}: {
  record: ReportEvidenceRecord;
  included: boolean;
  showStudent: boolean;
  timeZone: string;
  studentClassName?: string;
  followUpNumber?: number;
  onIncludedChange: (included: boolean) => void;
}) {
  const date = formatEvidenceCalendarDate(record.evidenceDate, timeZone);

  return (
    <li
      className={cn(
        "break-inside-avoid border-b border-line last:border-b-0",
        !included && "evidence-report-excluded"
      )}
    >
      <article className="evidence-report-entry grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-3 py-3.5 sm:grid-cols-[1.5rem_8rem_minmax(0,1fr)] print:grid-cols-[1.5in_minmax(0,1fr)] print:gap-4 print:py-2.5">
        <label className="evidence-report-screen-only -m-2.5 flex cursor-pointer items-start p-2.5">
          <input
            type="checkbox"
            checked={included}
            onChange={(event) => onIncludedChange(event.target.checked)}
            className="mt-0.5 size-4.5 accent-[var(--fg)]"
          />
          <span className="sr-only">
            {showStudent && record.studentDisplayName
              ? `Include ${record.studentDisplayName} entry from ${date}`
              : `Include entry from ${date}`}
          </span>
        </label>
        <div
          className={cn(
            "min-w-0 text-sm max-sm:flex max-sm:flex-wrap max-sm:gap-x-3 [overflow-wrap:anywhere] print:block",
            !included && "opacity-45"
          )}
        >
          <time
            dateTime={record.evidenceDate}
            className="font-semibold print:text-[10pt] print:tracking-tight"
          >
            {date}
          </time>
          {showStudent && record.studentDisplayName ? (
            <p className="font-semibold text-fg-2">{record.studentDisplayName}</p>
          ) : null}
          {hasReportFollowUp(record) ? (
            <p className="text-[13px] text-fg-2 print:text-[9pt]">
              Follow-up{followUpNumber ? ` ${followUpNumber}` : ""}
            </p>
          ) : null}
        </div>
        <div
          className={cn(
            "min-w-0 max-sm:col-start-2 print:col-start-2",
            !included && "opacity-45"
          )}
        >
          <EvidenceRecordContent
            record={record}
            includeClassGroup={record.classGroupName !== studentClassName}
            textClassName="whitespace-pre-wrap print:text-[11.5pt] print:leading-[1.4]"
            showStructuredSummary={false}
            photoLoading="eager"
            compact
          />
        </div>
      </article>
    </li>
  );
}

/**
 * A report as it will print, with a tick beside each entry to leave it out.
 * Everything outside the sheet stays on the screen.
 */
export function EvidenceReport({
  back,
  actions,
  filters,
  title,
  details = [],
  question,
  pageLabel,
  records,
  matchingCount = records.length,
  showStudents = false,
  studentClassName,
  isReady = true,
  empty,
}: {
  back: ReactNode;
  actions?: ReactNode;
  filters?: ReactNode;
  title: string;
  /** What is known about the student, under their name. */
  details?: string[];
  /** What the report was narrowed to, for whoever reads it. */
  question?: string;
  /** Repeated at the foot of every printed page. */
  pageLabel: string;
  records: ReportEvidenceRecord[];
  /** More than the records when a report is too long to hold them all. */
  matchingCount?: number;
  showStudents?: boolean;
  studentClassName?: string;
  /** False while newer evidence is on its way, so the old is not printed. */
  isReady?: boolean;
  /** Shown instead of the sheet when there is nothing to print. */
  empty?: ReactNode;
}): ReactElement {
  const groupModeName = useId();
  const timeZone = useBrowserTimeZone();
  const [groupMode, setGroupMode] = useState<EvidenceReportGroupMode>(
    showStudents ? "student" : "date"
  );
  const [excludedIds, setExcludedIds] = useState<Set<string>>(() => new Set());
  const includedRecords = useMemo(
    () => records.filter((record) => !excludedIds.has(record.id)),
    [records, excludedIds]
  );
  const groups = useMemo(
    () => groupReportEvidence(records, groupMode, timeZone),
    [records, groupMode, timeZone]
  );
  const includedCount = includedRecords.length;
  const followUps = includedRecords.filter(hasReportFollowUp);
  const followUpNumbers =
    followUps.length > 1
      ? new Map(followUps.map((record, index) => [record.id, index + 1]))
      : null;
  const summary = summarizeReportEvidence(includedRecords);
  const isPrintable = isReady && includedCount > 0;

  function setIncluded(id: string, included: boolean): void {
    setExcludedIds((current) => {
      const next = new Set(current);
      if (included) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <>
      <div className="evidence-report-page mx-auto w-full max-w-[880px] px-4 py-4 sm:px-6 lg:px-8 lg:py-6">
        {isPrintable ? <PrintedPageMargins label={pageLabel} /> : null}
        <div className="evidence-report-screen-only sticky top-0 z-20 -mx-4 mb-3 flex flex-wrap items-center justify-between gap-2 bg-base px-4 py-2 sm:-mx-6 sm:px-6 lg:top-[calc(4rem+1px)]">
          {back}
          <div className="flex flex-wrap items-center gap-2">
            {actions}
            <Button
              type="button"
              variant="solid"
              className="rounded-full"
              disabled={!isPrintable}
              onClick={() => window.print()}
            >
              <Printer aria-hidden="true" />
              <span>
                Print{" "}
                <span className="max-sm:sr-only">or save as PDF</span>
              </span>
            </Button>
          </div>
        </div>
        {filters ? (
          <div className="evidence-report-screen-only">{filters}</div>
        ) : null}

        {empty ?? (
          <>
            <div className="evidence-report-screen-only mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
              <fieldset className="flex flex-wrap items-center gap-x-1">
                <legend className="float-left mr-2 text-sm text-fg-2">
                  Group by
                </legend>
                {(showStudents
                  ? [STUDENT_GROUP_OPTION, ...GROUP_MODE_OPTIONS]
                  : GROUP_MODE_OPTIONS
                ).map((option) => (
                  <label
                    key={option.value}
                    className="flex min-h-11 cursor-pointer items-center rounded-full px-3.5 text-sm font-semibold text-fg-2 hover:text-fg has-checked:bg-well has-checked:text-fg has-focus-visible:ring-2 has-focus-visible:ring-fg lg:min-h-9"
                  >
                    <input
                      type="radio"
                      name={groupModeName}
                      value={option.value}
                      checked={groupMode === option.value}
                      onChange={() => setGroupMode(option.value)}
                      className="sr-only"
                    />
                    {option.label}
                  </label>
                ))}
              </fieldset>
              <p className="flex flex-wrap items-center gap-x-3 text-sm text-fg-2">
                <span aria-live="polite">
                  {includedCount === records.length
                    ? "Untick anything to leave it out."
                    : `${includedCount} of ${entryCountLabel(records.length)} included.`}
                </span>
                <button
                  type="button"
                  className="focus-ring min-h-11 rounded-sm font-semibold underline decoration-line-2 underline-offset-4 hover:text-fg hover:decoration-fg lg:min-h-9"
                  onClick={() =>
                    setExcludedIds(
                      new Set(
                        includedCount === records.length
                          ? records.map(({ id }) => id)
                          : []
                      )
                    )
                  }
                >
                  {includedCount === records.length ? "Untick all" : "Tick all"}
                </button>
              </p>
            </div>

            <div className="evidence-report-sheet plate rounded-md! px-5 py-7 sm:px-10 sm:py-10 print:rounded-none! print:border-0! print:p-0 print:shadow-none!">
              <BrandLockup size="sm" />
              <header className="mt-5 border-b-2 border-fg pb-3">
                <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
                  <div className="min-w-0 [overflow-wrap:anywhere]">
                    <h1 className="break-words font-editorial text-[34px] leading-none sm:text-[40px] print:text-[30pt]">
                      {title}
                    </h1>
                    {details.length > 0 ? (
                      <p className="mt-2 flex flex-wrap gap-x-4 text-sm text-fg-2 print:mt-1 print:text-[11pt]">
                        {details.map((detail) => (
                          <span key={detail}>{detail}</span>
                        ))}
                      </p>
                    ) : null}
                  </div>
                  <div className="text-sm text-fg-2 sm:text-right print:shrink-0 print:text-right">
                    {title === REPORT_NAME ? null : (
                      <p className="font-editorial text-lg text-fg print:text-[16pt]">
                        {REPORT_NAME}
                      </p>
                    )}
                    <PreparedDate />
                  </div>
                </div>
                {question ? (
                  <p className="mt-3 max-w-[64ch] text-[15px] leading-relaxed [overflow-wrap:anywhere] print:mt-2 print:text-[11pt]">
                    {question}
                  </p>
                ) : null}
              </header>

              {records.length < matchingCount ? (
                <p
                  role="status"
                  className="mt-3 rounded-md bg-live-soft px-3 py-2 text-sm print:px-0"
                >
                  This report holds the first {records.length} of{" "}
                  {matchingCount} entries, oldest first. Choose dates to include
                  the rest.
                </p>
              ) : null}

              {includedCount > 0 ? (
                <ReportSummary
                  summary={summary}
                  followUps={followUps}
                  totalCount={records.length}
                  timeZone={timeZone}
                  showStudents={showStudents}
                />
              ) : (
                <p className="evidence-report-screen-only border-b border-line-2 py-2.5 text-sm font-semibold">
                  Nothing is ticked, so there is nothing to print yet.
                </p>
              )}

              <section aria-label="Evidence">
                {groups.map((group, index) => {
                  const groupIncludedCount = group.records.filter(
                    ({ id }) => !excludedIds.has(id)
                  ).length;
                  const headingId = `${groupModeName}-group-${index}`;

                  return (
                    <section
                      key={`${groupMode}-${group.key}`}
                      aria-labelledby={headingId}
                      className={cn(
                        "mt-6 print:mt-4",
                        groupIncludedCount === 0 && "evidence-report-excluded"
                      )}
                    >
                      <div className="evidence-report-group-heading flex flex-wrap items-baseline justify-between gap-3 border-b border-line-2 pb-1.5">
                        <h2
                          id={headingId}
                          className="font-display text-lg font-semibold [overflow-wrap:anywhere] print:text-[14pt]"
                        >
                          {group.label}
                        </h2>
                        <p className="text-[13px] text-fg-2">
                          {entryCountLabel(groupIncludedCount)}
                        </p>
                      </div>
                      <ol>
                        {group.records.map((record) => (
                          <ReportEntry
                            key={record.id}
                            record={record}
                            included={!excludedIds.has(record.id)}
                            showStudent={showStudents}
                            timeZone={timeZone}
                            studentClassName={studentClassName}
                            followUpNumber={followUpNumbers?.get(record.id)}
                            onIncludedChange={(included) =>
                              setIncluded(record.id, included)
                            }
                          />
                        ))}
                      </ol>
                    </section>
                  );
                })}
              </section>
              <ReportCounts summary={summary} />
            </div>
          </>
        )}
      </div>
      {isReady ? null : (
        <div className="evidence-report-unready-print">
          <p className="font-display text-2xl font-semibold">
            This report was not printed.
          </p>
          <p className="mt-2 text-sm">
            It was still loading the evidence you chose. Wait for it to finish in
            ClassTrace, then print again.
          </p>
        </div>
      )}
    </>
  );
}
