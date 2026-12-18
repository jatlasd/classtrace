"use client";

import { useId, useMemo, useState, useSyncExternalStore } from "react";
import type { ReactElement } from "react";
import { Check } from "lucide-react";
import { EvidenceRecordContent } from "@/components/evidence/evidence-record-content";
import { ValidatedStamp } from "@/components/evidence/validated-stamp";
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

type EvidenceReportBodyProps = {
  records: ReportEvidenceRecord[];
  showStudents?: boolean;
  studentClassName?: string;
};

const STUDENT_GROUP_OPTION = { value: "student", label: "Student" } as const;

const GROUP_MODE_OPTIONS: { value: EvidenceReportGroupMode; label: string }[] = [
  { value: "date", label: "Date" },
  { value: "type", label: "Evidence type" },
  { value: "topic", label: "Topic" },
];

const GROUP_MODE_DESCRIPTIONS: Record<EvidenceReportGroupMode, string> = {
  date: "By month, oldest to newest",
  type: "By evidence type, oldest to newest",
  topic: "By topic, oldest to newest",
  student: "By student, oldest to newest",
};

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

export function EvidenceReportPageIdentity({
  label,
}: {
  label: string;
}): ReactElement {
  // Chromium ignores overflow-wrap in page margins. Allow long names to wrap.
  const footer = label.replace(/\S{24}(?=\S)/gu, "$&\u200b");
  return (
    <>
      <div className="hidden pb-5 print:block">
        <BrandLockup size="sm" />
      </div>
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
    </>
  );
}

export function EvidenceReportPreparedDate({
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

function SummaryFact({ term, value }: { term: string; value: string }) {
  return (
    <div className="py-3 pr-4">
      <dt className="label text-fg-3">{term}</dt>
      <dd className="mt-1 font-display text-xl font-semibold leading-tight text-fg">
        {value}
      </dd>
    </div>
  );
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
    <section
      className="mb-10 print:mb-0"
      aria-labelledby="report-summary-heading"
    >
      {entryCount > 0 ? (
        <div className="hidden break-inside-avoid flex-wrap items-baseline gap-x-5 border-b border-line-2 py-2 text-[10pt] text-fg-2 print:flex">
          <span className="mr-auto font-semibold text-fg">{dateSpan}</span>
          {showStudents ? (
            <span>{studentCount} {studentCount === 1 ? "student" : "students"}</span>
          ) : null}
          <span className="font-semibold text-fg">
            <Check aria-hidden="true" className="mr-1 inline size-3.5" strokeWidth={2.5} />
            {entryCount === totalCount ? entryCount : `${entryCount} of ${totalCount}`}{" "}
            validated {totalCount === 1 ? "entry" : "entries"}
          </span>
          {photoCount > 0 ? <span>{photoCount} with photo</span> : null}
          {followUpCount > 0 ? (
            <span>{followUpCount} {followUpCount === 1 ? "follow-up" : "follow-ups"}</span>
          ) : null}
        </div>
      ) : null}
      <div className="evidence-report-screen-only flex flex-wrap items-baseline justify-between gap-3 border-b border-line pb-3">
        <h2
          id="report-summary-heading"
          className="font-display text-2xl font-semibold text-fg"
        >
          Summary
        </h2>
        <p className="label text-fg-3">
          {entryCount === totalCount
            ? `Covers ${totalCount === 1 ? "" : "all "}${entryCountLabel(totalCount)}`
            : `Covers ${entryCount} of ${entryCountLabel(totalCount)}`}
        </p>
      </div>

      <dl
        className={cn(
          "evidence-report-screen-only grid grid-cols-2 border-b border-line",
          showStudents
            ? "sm:grid-cols-[1fr_1fr_1.75fr_1fr_1fr]"
            : "sm:grid-cols-[1fr_1.75fr_1fr_1fr]"
        )}
      >
        {showStudents ? (
          <SummaryFact term="Students" value={String(summary.studentCount)} />
        ) : null}
        <SummaryFact term="Entries" value={String(summary.entryCount)} />
        <SummaryFact term="Date span" value={dateSpan} />
        <SummaryFact term="With photo" value={String(summary.photoCount)} />
        <SummaryFact term="Follow-ups" value={String(summary.followUpCount)} />
      </dl>

      {followUps.length > 0 ? (
        <div className="mt-6 print:mt-4 print:border-l-2 print:border-fg print:pl-3">
          <h3 className="break-after-avoid border-b border-line pb-1.5 font-display text-lg font-semibold text-fg print:border-0 print:pb-0 print:text-[13pt]">
            Follow-ups
          </h3>
          <ol>
            {followUps.map((record, index) => (
              <li
                key={record.id}
                className="break-inside-avoid grid gap-1 border-b border-line py-2.5 text-[13px] last:border-b-0 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-6 print:grid-cols-[1.5in_minmax(0,1fr)] print:gap-1 print:py-1 print:text-[11pt]"
              >
                <time dateTime={record.evidenceDate} className="font-semibold text-fg-2 print:text-[10pt] print:tracking-tight">
                  {formatEvidenceCalendarDate(record.evidenceDate, timeZone)}
                </time>
                <span className="min-w-0 break-words whitespace-pre-wrap text-fg [overflow-wrap:anywhere]">
                  {followUps.length > 1 ? (
                    <span className="hidden font-semibold print:inline">{index + 1}. </span>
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

function ReportEvidenceItem({
  record,
  included,
  showStudent,
  studentPrintOnly,
  timeZone,
  studentClassName,
  followUpNumber,
  onIncludedChange,
}: {
  record: ReportEvidenceRecord;
  included: boolean;
  showStudent: boolean;
  studentPrintOnly: boolean;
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
      <article className="evidence-report-entry grid gap-3 py-5 sm:grid-cols-[10rem_minmax(0,1fr)_auto] sm:gap-6 print:grid-cols-[1.5in_minmax(0,1fr)] print:gap-4 print:py-2.5">
        <div className="min-w-0 flex items-center justify-between gap-3 [overflow-wrap:anywhere] sm:block">
          <time
            dateTime={record.evidenceDate}
            className="block text-[13px] font-semibold text-fg-2 sm:pt-0.5 print:text-[10pt] print:tracking-tight print:text-fg"
          >
            {date}
          </time>
          {showStudent && studentPrintOnly && record.studentDisplayName ? (
            <p className="evidence-report-print-only mt-1 text-[13px] font-semibold text-fg">
              {record.studentDisplayName}
            </p>
          ) : null}
          {hasReportFollowUp(record) ? (
            <p className="hidden text-[9pt] font-medium text-fg-2 print:block">
              Follow-up{followUpNumber ? ` ${followUpNumber}` : ""}
            </p>
          ) : null}
          <label className="evidence-report-screen-only inline-flex min-h-11 items-center gap-2 text-[13px] text-fg-2 sm:mt-1 lg:min-h-8">
            <input
              type="checkbox"
              checked={included}
              onChange={(event) => onIncludedChange(event.target.checked)}
              className="size-4 accent-[var(--fg)]"
            />
            Include{" "}
            <span className="sr-only">
              {showStudent && record.studentDisplayName
                ? `${record.studentDisplayName} entry from ${date}`
                : `entry from ${date}`}
            </span>
          </label>
        </div>
        <div className={cn("min-w-0", !included && "opacity-45")}>
          {showStudent && !studentPrintOnly && record.studentDisplayName ? (
            <p className="text-[13px] font-semibold text-fg [overflow-wrap:anywhere]">
              {record.studentDisplayName}
            </p>
          ) : null}
          <EvidenceRecordContent
            record={record}
            includeClassGroup={record.classGroupName !== studentClassName}
            textClassName="mt-1 whitespace-pre-wrap print:mt-0 print:text-[11.5pt] print:leading-[1.4]"
            showStructuredSummary={false}
            photoLoading="eager"
            compact
          />
        </div>
        <ValidatedStamp className="evidence-report-screen-only self-start text-fg-3" />
      </article>
    </li>
  );
}

export function EvidenceReportBody({
  records,
  showStudents = false,
  studentClassName,
}: EvidenceReportBodyProps): ReactElement {
  const groupModeName = useId();
  const timeZone = useBrowserTimeZone();
  const [groupMode, setGroupMode] = useState<EvidenceReportGroupMode>(
    showStudents ? "student" : "date"
  );
  const groupModeOptions = showStudents
    ? [STUDENT_GROUP_OPTION, ...GROUP_MODE_OPTIONS]
    : GROUP_MODE_OPTIONS;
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
  const summary = summarizeReportEvidence(includedRecords);
  const followUps = includedRecords.filter(hasReportFollowUp);
  const followUpNumbers = followUps.length > 1
    ? new Map(followUps.map((record, index) => [record.id, index + 1]))
    : null;

  function setIncluded(id: string, included: boolean): void {
    setExcludedIds((current) => {
      const next = new Set(current);
      if (included) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  return (
    <>
      <div className="evidence-report-screen-only mb-8 flex flex-col gap-4 border-y border-line py-4 sm:flex-row sm:items-end sm:justify-between">
        <fieldset>
          <legend className="label mb-1 text-fg-2">Organize by</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {groupModeOptions.map((option) => (
              <label
                key={option.value}
                className="inline-flex min-h-11 items-center gap-2 text-sm text-fg lg:min-h-8"
              >
                <input
                  type="radio"
                  name={groupModeName}
                  value={option.value}
                  checked={groupMode === option.value}
                  onChange={() => setGroupMode(option.value)}
                  className="size-4 accent-[var(--fg)]"
                />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-wrap items-center gap-2">
          <p className="mr-2 text-[13px] text-fg-2" aria-live="polite">
            {includedCount} of {records.length} entries included
          </p>
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={excludedIds.size === 0}
            onClick={() => setExcludedIds(new Set())}
          >
            Include all
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={includedCount === 0}
            onClick={() => setExcludedIds(new Set(records.map(({ id }) => id)))}
          >
            Include none
          </Button>
        </div>
      </div>

      <ReportSummary
        summary={summary}
        followUps={followUps}
        totalCount={records.length}
        timeZone={timeZone}
        showStudents={showStudents}
      />

      <section
        className="evidence-report-print-root"
        aria-labelledby="report-evidence-heading"
      >
        <div className="evidence-report-screen-only flex flex-wrap items-baseline justify-between gap-3 border-b border-line pb-3">
          <h2
            id="report-evidence-heading"
            className="font-display text-2xl font-semibold text-fg"
          >
            Evidence
          </h2>
          <p className="label text-fg-3">{GROUP_MODE_DESCRIPTIONS[groupMode]}</p>
        </div>

        {includedCount === 0 ? (
          <div className="plate my-4 px-6 py-8 text-center text-[15px] leading-relaxed text-fg-2">
            <p className="font-display text-2xl font-semibold text-fg">
              No entries are included.
            </p>
            <p className="mx-auto mt-2 max-w-[48ch]">
              Select the entries this report should contain before printing.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="evidence-report-screen-only mt-4"
              onClick={() => setExcludedIds(new Set())}
            >
              Include all
            </Button>
          </div>
        ) : null}

        {groups.map((group, index) => {
          const groupIncludedCount = group.records.filter(
            (record) => !excludedIds.has(record.id)
          ).length;
          const headingId = `${groupModeName}-group-${index}`;

          return (
            <section
              key={`${groupMode}-${group.key}`}
              aria-labelledby={headingId}
              className={cn(
                "mt-7 print:mt-4",
                groupIncludedCount === 0 && "evidence-report-excluded"
              )}
            >
              <div className="evidence-report-group-heading flex flex-wrap items-baseline justify-between gap-3 border-b border-line-2 pb-1.5">
                <h3
                  id={headingId}
                  className="font-display text-lg font-semibold text-fg [overflow-wrap:anywhere] print:text-[14pt]"
                >
                  {group.label}
                </h3>
                <p className="label text-fg-3">
                  {entryCountLabel(groupIncludedCount)}
                </p>
              </div>
              <ol>
                {group.records.map((record) => (
                  <ReportEvidenceItem
                    key={record.id}
                    record={record}
                    included={!excludedIds.has(record.id)}
                    showStudent={showStudents}
                    studentPrintOnly={groupMode === "student"}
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
    </>
  );
}
