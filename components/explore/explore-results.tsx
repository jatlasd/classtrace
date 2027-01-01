"use client";

import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { runExploreSupportingEvidenceQuery } from "@/actions/explore-evidence";
import { EvidenceClassification } from "@/components/evidence/evidence-classification";
import { EvidencePhoto } from "@/components/evidence/evidence-photo";
import { EvidenceRecordContent } from "@/components/evidence/evidence-record-content";
import { formatEvidenceDate } from "@/components/explore/explore-query-summary";
import { Button } from "@/components/ui/button";
import { searchWords } from "@/lib/evidence/evidence-text-search";
import { exploreDateContext } from "@/lib/evidence/explore-dates";
import type {
  ExploreEvidenceQuery,
  ExploreStudentGroup,
} from "@/lib/evidence/explore-evidence-contract";
import type { StudentSavedEvidenceRecord } from "@/lib/evidence/saved-evidence-record";
import { routes } from "@/lib/routes";

const highlightedWords = ({ text }: ExploreEvidenceQuery) =>
  searchWords(text).map((word) => word.replace(/^@/, ""));

function EvidenceResultRow({
  record,
  group,
  highlight,
}: {
  record: StudentSavedEvidenceRecord;
  /** The student these rows are already listed under. */
  group?: ExploreStudentGroup;
  highlight: string[];
}) {
  return (
    <li className="py-5">
      <article
        aria-label={`Saved evidence for ${record.studentDisplayName}`}
        className={`grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-2 sm:gap-x-6 ${
          group ? "md:grid-cols-[1fr_7rem]" : "md:grid-cols-[20%_1fr_7rem]"
        }`}
      >
        {group ? null : (
          <div className="min-w-0">
            <Link
              href={routes.student(record.rosterStudentId)}
              className="focus-ring rounded-sm font-display text-[20px] font-semibold leading-tight underline-offset-4 [overflow-wrap:anywhere] hover:underline"
            >
              {record.studentDisplayName}
            </Link>
            {record.classGroupName ? (
              <p className="mt-0.5 text-[13px] text-fg-2 [overflow-wrap:anywhere]">
                {record.classGroupName}
              </p>
            ) : null}
          </div>
        )}
        <time
          dateTime={record.evidenceDate}
          className={`row-start-1 pt-1 text-[13px] font-medium tabular-nums text-fg-2 md:row-auto md:text-right ${
            group
              ? "col-span-2 md:col-span-1 md:col-start-2"
              : "col-start-2 md:col-start-3"
          }`}
        >
          {formatEvidenceDate(record.evidenceDate)}
        </time>
        <div
          className={`col-span-2 flex min-w-0 items-start gap-3 md:col-span-1 md:row-start-1 ${
            group ? "md:col-start-1" : "md:col-start-2"
          }`}
        >
          <div className="min-w-0 flex-1 empty:hidden">
            {group &&
            record.classGroupName &&
            record.classGroupName !== group.classGroupName ? (
              <p className="mb-1 text-[13px] font-medium text-fg-2 [overflow-wrap:anywhere]">
                Class at capture: {record.classGroupName}
              </p>
            ) : null}
            {record.evidenceType ? (
              <p className="mb-1.5">
                <EvidenceClassification label={record.evidenceType} />
              </p>
            ) : null}
            <EvidenceRecordContent
              record={record}
              showPhoto={false}
              showEvidenceType={false}
              compact
              showStructuredSummary={false}
              highlight={highlight}
              textClassName="max-w-[68ch] text-[16px]! leading-[1.55]!"
            />
          </div>
          {record.hasPhoto ? (
            <EvidencePhoto
              evidenceId={record.id}
              evidenceDate={record.evidenceDate}
              width={record.photoWidth}
              height={record.photoHeight}
              className="size-20! sm:size-24!"
            />
          ) : null}
        </div>
      </article>
    </li>
  );
}

export function ResultPagination({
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

export function EvidenceResults({
  records,
  query,
}: {
  records: StudentSavedEvidenceRecord[];
  query: ExploreEvidenceQuery;
}) {
  const highlight = highlightedWords(query);
  return (
    <ol className="divide-y divide-line">
      {records.map((record) => (
        <EvidenceResultRow
          key={record.id}
          record={record}
          highlight={highlight}
        />
      ))}
    </ol>
  );
}

type StudentEvidence = {
  records: StudentSavedEvidenceRecord[];
  page: number;
  hasNewer: boolean;
  hasOlder: boolean;
};

function StudentResult({
  student,
  query,
  disabled,
}: {
  student: ExploreStudentGroup;
  query: ExploreEvidenceQuery;
  disabled: boolean;
}) {
  const id = useId();
  const [isExpanded, setIsExpanded] = useState(false);
  const [evidence, setEvidence] = useState<StudentEvidence | null>(null);
  const [failure, setFailure] = useState<{ page: number; error: string } | null>(
    null
  );
  const [isPending, startTransition] = useTransition();
  const count = `${student.matchingEvidenceCount} ${
    student.matchingEvidenceCount === 1 ? "record" : "records"
  }`;

  function load(page: number): void {
    setFailure(null);
    startTransition(async () => {
      const response = await runExploreSupportingEvidenceQuery({
        query,
        studentId: student.id,
        page,
        dateContext: exploreDateContext(query.date),
      });
      if (response.success) setEvidence(response);
      else setFailure({ page, error: response.error });
    });
  }

  function toggle(): void {
    setIsExpanded(!isExpanded);
    if (!isExpanded && !evidence && !isPending) load(1);
  }

  return (
    <li>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3.5">
        <div className="min-w-0 sm:flex sm:items-baseline sm:gap-4">
          <Link
            href={routes.student(student.id)}
            className="focus-ring rounded-sm font-display text-xl font-semibold underline-offset-4 [overflow-wrap:anywhere] hover:underline sm:w-[25%]"
          >
            {student.displayName}
          </Link>
          {student.classGroupName ? (
            <p className="text-[13px] text-fg-2 [overflow-wrap:anywhere] sm:text-sm">
              {query.classIds.length > 0 ? "Current class: " : ""}
              {student.classGroupName}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          aria-label={`${isExpanded ? "Hide" : "Show"} evidence for ${student.displayName}, ${count}`}
          aria-expanded={isExpanded}
          aria-controls={isExpanded ? `${id}-evidence` : undefined}
          disabled={disabled}
          onClick={toggle}
          className="focus-ring flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold tabular-nums hover:bg-well aria-expanded:bg-well"
        >
          {count}
          <ChevronDown
            aria-hidden="true"
            className={`size-4 ${isExpanded ? "rotate-180" : ""}`}
          />
        </button>
      </div>

      {isExpanded ? (
        <div
          id={`${id}-evidence`}
          className="mb-4 rounded-xl border border-line bg-plate px-4 pb-2 pt-1"
        >
          {failure ? (
            <div role="alert" className="py-3 text-sm text-danger">
              <p>{failure.error}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => load(failure.page)}
              >
                Try again
              </Button>
            </div>
          ) : evidence ? (
            <>
              <ol className="divide-y divide-line">
                {evidence.records.map((record) => (
                  <EvidenceResultRow
                    key={record.id}
                    record={record}
                    group={student}
                    highlight={highlightedWords(query)}
                  />
                ))}
              </ol>
              <ResultPagination
                page={evidence.page}
                hasNewer={evidence.hasNewer}
                hasOlder={evidence.hasOlder}
                pending={isPending}
                onPage={load}
                label={`Evidence pages for ${student.displayName}`}
              />
            </>
          ) : (
            <p role="status" className="py-4 text-sm text-fg-2">
              Loading evidence…
            </p>
          )}
        </div>
      ) : null}
    </li>
  );
}

export function StudentResults({
  students,
  query,
  disabled,
}: {
  students: ExploreStudentGroup[];
  query: ExploreEvidenceQuery;
  disabled: boolean;
}) {
  return (
    <ol className="divide-y divide-line">
      {students.map((student) => (
        <StudentResult
          key={student.id}
          student={student}
          query={query}
          disabled={disabled}
        />
      ))}
    </ol>
  );
}
