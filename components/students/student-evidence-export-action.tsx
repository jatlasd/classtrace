"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { exportStudentEvidence } from "@/actions/evidence";
import { Button } from "@/components/ui/button";
import type { ExportStudentEvidenceResult } from "@/lib/evidence/export-student-evidence";

type ExportStatus =
  | { state: "idle" }
  | { state: "pending" }
  | { state: "success"; recordCount: number }
  | { state: "error"; message: string };

type StudentEvidenceExportActionProps = {
  studentId: string;
  evidenceCount: number;
};

function downloadCsv(result: Extract<ExportStudentEvidenceResult, { success: true }>): void {
  const blob = new Blob([result.content], { type: result.mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = result.filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function statusMessage(status: ExportStatus): string {
  if (status.state === "pending") {
    return "Preparing CSV…";
  }

  if (status.state === "success") {
    return status.recordCount === 1
      ? "CSV ready with 1 record."
      : `CSV ready with ${status.recordCount} records.`;
  }

  if (status.state === "error") {
    return status.message;
  }

  return "";
}

export function StudentEvidenceExportAction({
  studentId,
  evidenceCount,
}: StudentEvidenceExportActionProps) {
  const [status, setStatus] = useState<ExportStatus>({ state: "idle" });
  const hasEvidence = evidenceCount > 0;
  const message = hasEvidence
    ? statusMessage(status)
    : "No validated evidence to export yet.";

  async function handleExport(): Promise<void> {
    if (!hasEvidence || status.state === "pending") {
      return;
    }

    setStatus({ state: "pending" });
    let result: ExportStudentEvidenceResult;
    try {
      result = await exportStudentEvidence({ studentId });
    } catch {
      setStatus({ state: "error", message: "Failed to export evidence." });
      return;
    }

    if (!result.success) {
      setStatus({ state: "error", message: result.error });
      return;
    }

    downloadCsv(result);
    setStatus({ state: "success", recordCount: result.recordCount });
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <Button
        type="button"
        variant="outline"
        className="rounded-full"
        onClick={handleExport}
        disabled={!hasEvidence || status.state === "pending"}
      >
        <Download className="size-4" aria-hidden="true" />
        {status.state === "pending" ? (
          "Preparing CSV…"
        ) : (
          <span>
            Export{" "}
            <span className="max-sm:sr-only">
              {evidenceCount === 1 ? "as CSV" : `all ${evidenceCount} as CSV`}
            </span>
          </span>
        )}
      </Button>
      <p
        className={
          message
            ? `text-xs leading-relaxed ${
                status.state === "error" ? "text-danger" : "text-fg-3"
              }`
            : "sr-only"
        }
        role={status.state === "error" ? "alert" : "status"}
        aria-live={status.state === "error" ? "assertive" : "polite"}
      >
        {message}
      </p>
    </div>
  );
}
