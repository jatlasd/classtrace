"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Archive, Trash2 } from "lucide-react";
import { archiveRosterStudent, deleteRosterStudent } from "@/actions/roster";
import { Button } from "@/components/ui/button";
import { ConfirmationPanel } from "@/components/ui/confirmation-panel";
import { RosterFormMessage } from "@/components/roster/roster-form-message";
import { isDraftAbout } from "@/lib/drafts/draft-review";
import { getOpenDraftStore } from "@/lib/drafts/page-draft-store";
import type { RosterStudentDisplay } from "@/lib/students/roster-students";

export function RosterStudentRowActions({
  student,
}: {
  student: Pick<RosterStudentDisplay, "id" | "displayName" | "mentionHandle">;
}) {
  const { id: studentId, displayName: studentDisplayName } = student;
  const router = useRouter();
  const trigger = useRef<HTMLButtonElement>(null);
  const [action, setAction] = useState<"archive" | "delete" | null>(null);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();
  const deleting = action === "delete";
  const hasLockedDrafts =
    deleting && (getOpenDraftStore()?.getSnapshot().lockedDrafts ?? 0) > 0;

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
      if (deleting) {
        // Only a browser can tell which drafts were about them.
        getOpenDraftStore()?.discardMatching((draft) =>
          isDraftAbout(draft, student)
        );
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
              ? `Permanently delete ${studentDisplayName} with all their saved evidence and photos? This cannot be undone. This browser will also try to delete matching drafts it has loaded. Check other devices for offline or newer drafts.${
                  hasLockedDrafts
                    ? " Drafts this browser can’t open are not deleted. Delete those on a connected device."
                    : ""
                }`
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
