"use client";

import { ArrowLeft } from "lucide-react";
import { useEffect, useRef, type ReactElement } from "react";
import { EvidenceReport } from "@/components/reports/evidence-report";
import type { StudentSavedEvidenceRecord } from "@/lib/evidence/saved-evidence-record";

export function ExploreReportView({
  question,
  records,
  totalCount,
  onBack,
}: {
  question: string;
  records: StudentSavedEvidenceRecord[];
  totalCount: number;
  onBack: () => void;
}): ReactElement {
  const backRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    window.scrollTo?.(0, 0);
    backRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <EvidenceReport
      back={
        <button
          ref={backRef}
          type="button"
          onClick={onBack}
          className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-medium text-fg-2 hover:underline"
        >
          <ArrowLeft aria-hidden className="size-4" /> Back to results
        </button>
      }
      title="Evidence report"
      question={question}
      pageLabel="Evidence report"
      records={records}
      matchingCount={totalCount}
      showStudents
    />
  );
}
