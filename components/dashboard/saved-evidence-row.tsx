"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { deleteEvidence } from "@/actions/evidence";
import {
  EvidenceClassification,
  EvidenceTypeMark,
} from "@/components/evidence/evidence-classification";
import { EvidenceRecordContent } from "@/components/evidence/evidence-record-content";
import { EvidencePhoto } from "@/components/evidence/evidence-photo";
import { Button } from "@/components/ui/button";
import { formatEvidenceCalendarDate } from "@/lib/evidence/evidence-calendar-date";
import type { StudentSavedEvidenceRecord } from "@/lib/evidence/saved-evidence-record";
import { routes } from "@/lib/routes";
import { Trash2 } from "lucide-react";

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
  const router = useRouter();
  const deleteButtonRef = useRef<HTMLButtonElement>(null);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [isPending, startTransition] = useTransition();
  const evidenceDate = formatEvidenceCalendarDate(
    record.evidenceDate,
    evidenceTimeZone
  );
  const contentRecord = record.hasPhoto
    ? { ...record, hasPhoto: false }
    : record;

  function handleDelete(): void {
    setDeleteError("");
    startTransition(async () => {
      const result = await deleteEvidence({ evidenceId: record.id });

      if (!result.success) {
        setDeleteError(result.error);
        setIsConfirmingDelete(false);
        return;
      }

      onDeleted?.(record.id);
      router.refresh();
    });
  }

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
        <Button
          ref={deleteButtonRef}
          type="button"
          variant="ghost"
          size="icon"
          className="-mr-2 -mt-2 -mb-1 text-fg-3 hover:text-danger [@media(hover:hover)]:opacity-0 group-focus-within/row:opacity-100 group-hover/row:opacity-100"
          disabled={isPending}
          onClick={() => {
            setIsConfirmingDelete(true);
            setDeleteError("");
          }}
          aria-label={`Delete evidence for ${record.studentDisplayName}`}
        >
          <Trash2 aria-hidden="true" className="size-4" />
        </Button>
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

      {isConfirmingDelete ? (
        <div className="mt-4 space-y-3 rounded-md border-l-2 border-danger bg-danger-soft px-4 py-3">
          <p className="text-sm font-medium leading-relaxed text-danger">
            Permanently delete this evidence record
            {record.hasPhoto ? " and its photo" : ""}? This cannot be undone.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={handleDelete}
              disabled={isPending}
              autoFocus
              aria-label={`Permanently delete evidence for ${record.studentDisplayName}`}
            >
              {isPending ? "Deleting…" : "Delete evidence"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                deleteButtonRef.current?.focus();
                setIsConfirmingDelete(false);
                setDeleteError("");
              }}
              disabled={isPending}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : null}

      {deleteError ? (
        <p className="mt-3 text-xs leading-relaxed text-danger" role="alert">
          {deleteError}
        </p>
      ) : null}
    </article>
  );
}
