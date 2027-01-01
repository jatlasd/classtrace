"use client";

import Link from "next/link";
import {
  EvidenceClassification,
  EvidenceTypeMark,
} from "@/components/evidence/evidence-classification";
import { EvidenceRecordContent } from "@/components/evidence/evidence-record-content";
import { EvidencePhoto } from "@/components/evidence/evidence-photo";
import { useEvidenceDeletion } from "@/components/evidence/use-evidence-deletion";
import { formatEvidenceCalendarDate } from "@/lib/evidence/evidence-calendar-date";
import type { StudentSavedEvidenceRecord } from "@/lib/evidence/saved-evidence-record";
import { routes } from "@/lib/routes";

type SavedEvidenceRowProps = {
  record: StudentSavedEvidenceRecord;
  evidenceTimeZone: string;
  onDeleted?: (evidenceId: string) => void;
};

export function SavedEvidenceRow({
  record,
  evidenceTimeZone,
  onDeleted,
}: SavedEvidenceRowProps) {
  const evidenceDate = formatEvidenceCalendarDate(
    record.evidenceDate,
    evidenceTimeZone
  );
  const contentRecord = record.hasPhoto
    ? { ...record, hasPhoto: false }
    : record;

  const { deleteButton, deleteConfirmation } = useEvidenceDeletion({
    evidenceId: record.id,
    hasPhoto: record.hasPhoto,
    label: `evidence for ${record.studentDisplayName}`,
    onDeleted,
  });

  return (
    <article
      aria-label={`Saved evidence for ${record.studentDisplayName} on ${evidenceDate}`}
      className="group/row relative border-b border-line py-5 last:border-0 sm:pl-14"
    >
      <EvidenceTypeMark
        label={record.evidenceType}
        size="lg"
        className="absolute left-0 top-4"
      />
      <div className="flex items-start justify-between gap-x-2">
        <div className="flex min-h-8 min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5 pl-11 sm:pl-0">
          <Link
            href={routes.student(record.rosterStudentId)}
            className="break-words font-display text-xl font-semibold leading-tight text-fg underline-offset-4 outline-none [overflow-wrap:anywhere] hover:underline focus-visible:ring-2 focus-visible:ring-fg focus-visible:ring-offset-2 focus-visible:ring-offset-base"
          >
            {record.studentDisplayName}
          </Link>
          {record.evidenceType ? (
            <EvidenceClassification
              label={record.evidenceType}
              showMark={false}
            />
          ) : null}
          {record.classGroupName ? (
            <span className="text-[13px] text-fg-3 [overflow-wrap:anywhere]">
              {record.classGroupName}
            </span>
          ) : null}
        </div>
        <div className="-mr-2 -mt-2 -mb-1 shrink-0">{deleteButton}</div>
      </div>

      <div
        className={`mt-2 sm:mt-0 ${record.hasPhoto && (record.evidenceNote || record.summary) ? "sm:flex sm:items-start sm:gap-4" : ""}`}
      >
        <div className="min-w-0 flex-1">
          <EvidenceRecordContent
            record={contentRecord}
            presentation="journal"
            showStructuredSummary={false}
            showEvidenceType={false}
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
                : "mt-2"
            }
          />
        ) : null}
      </div>

      {deleteConfirmation}
    </article>
  );
}
