"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { RotateCcw } from "lucide-react";
import { restoreRosterStudent } from "@/actions/roster";
import { Button } from "@/components/ui/button";

type ActiveClassOption = {
  id: string;
  name: string;
};

type ArchivedRosterStudentActionsProps = {
  studentId: string;
  studentDisplayName: string;
  activeClasses: ActiveClassOption[];
  defaultClassGroupId: string | null;
};

export function ArchivedRosterStudentActions({
  studentId,
  studentDisplayName,
  activeClasses,
  defaultClassGroupId,
}: ArchivedRosterStudentActionsProps) {
  const router = useRouter();
  const initialClassGroupId =
    defaultClassGroupId &&
    activeClasses.some((classGroup) => classGroup.id === defaultClassGroupId)
      ? defaultClassGroupId
      : activeClasses[0]?.id ?? "";
  const [classGroupId, setClassGroupId] = useState(initialClassGroupId);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();
  const hasActiveClasses = activeClasses.length > 0;

  function handleRestore(): void {
    setError("");
    startTransition(async () => {
      const result = await restoreRosterStudent({ studentId, classGroupId });

      if (!result.success) {
        setError(result.error);
        return;
      }

      router.refresh();
    });
  }

  return (
    <div className="flex w-full min-w-0 flex-wrap items-end gap-2 sm:w-auto">
      {hasActiveClasses ? (
        <>
          <label className="label block min-w-0 flex-1 basis-36 text-fg-2 sm:w-52">
            Restore to class
            <select
              value={classGroupId}
              onChange={(event) => setClassGroupId(event.target.value)}
              disabled={isPending}
              className="field mt-1 block"
            >
              {activeClasses.map((classGroup) => (
                <option key={classGroup.id} value={classGroup.id}>
                  {classGroup.name}
                </option>
              ))}
            </select>
          </label>
          <Button
            type="button"
            variant="outline"
            className="rounded-full"
            onClick={handleRestore}
            disabled={isPending || !classGroupId}
            aria-label={`Restore student ${studentDisplayName}`}
          >
            <RotateCcw className="size-3.5" />
            {isPending ? "Restoring…" : "Restore student"}
          </Button>
        </>
      ) : (
        <p className="text-xs leading-relaxed text-fg-2">
          Create or restore a class before restoring this student.
        </p>
      )}

      {error ? (
        <p className="basis-full text-sm leading-relaxed text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
