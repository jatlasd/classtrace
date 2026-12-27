"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Archive, Trash2 } from "lucide-react";
import { archiveRosterStudent, deleteRosterStudent } from "@/actions/roster";
import { Button } from "@/components/ui/button";
import { ConfirmationPanel } from "@/components/ui/confirmation-panel";
import { RosterFormMessage } from "@/components/roster/roster-form-message";

export function RosterStudentRowActions({
  studentId,
  studentDisplayName,
}: {
  studentId: string;
  studentDisplayName: string;
}) {
  const router = useRouter();
  const trigger = useRef<HTMLButtonElement>(null);
  const [action, setAction] = useState<"archive" | "delete" | null>(null);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();
  const deleting = action === "delete";

  function confirm() {
    if (!action || isPending) return;
    startTransition(async () => {
      const result = deleting
        ? await deleteRosterStudent({ studentId })
        : await archiveRosterStudent({ studentId });
      setAction(null);
      if (!result.success) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-3 border-t border-line pt-3 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap gap-2">
        {(["archive", "delete"] as const).map((kind) => (
          <Button
            key={kind}
            type="button"
            variant="ghost"
            size="sm"
            className={kind === "delete" ? "text-danger hover:text-danger" : ""}
            aria-label={`${kind === "delete" ? "Delete" : "Archive"} student ${studentDisplayName}`}
            disabled={isPending}
            onClick={(event) => {
              trigger.current = event.currentTarget;
              setAction(kind);
              setError("");
            }}
          >
            {kind === "delete" ? (
              <>
                <Trash2 aria-hidden />
                Delete student
              </>
            ) : (
              <>
                <Archive aria-hidden />
                Archive student
              </>
            )}
          </Button>
        ))}
      </div>
      {action ? (
        <ConfirmationPanel
          key={action}
          initialFocus="cancel"
          ariaLabel={`${deleting ? "Delete" : "Archive"} ${studentDisplayName}?`}
          description={
            deleting
              ? `Permanently delete ${studentDisplayName} with all their evidence, photos and drafts? This cannot be undone.`
              : `Archive ${studentDisplayName}? They will leave the active roster and Capture. You can restore them with their saved evidence from the archive.`
          }
          tone={deleting ? "destructive" : "default"}
          confirmLabel={deleting ? "Delete permanently" : "Archive student"}
          confirmAriaLabel={`${deleting ? "Permanently delete" : "Confirm archive"} student ${studentDisplayName}`}
          pendingLabel={deleting ? "Deleting…" : "Archiving…"}
          disabled={isPending}
          onConfirm={confirm}
          onCancel={() => {
            setAction(null);
            trigger.current?.focus();
          }}
        />
      ) : null}
      <RosterFormMessage id={`student-action-error-${studentId}`} message={error} />
    </div>
  );
}
