"use client";

import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { type FormEvent, useRef, useState, useTransition } from "react";
import { createRosterStudent } from "@/actions/roster";
import { ROSTER_INPUT_CLASS_NAME } from "@/components/roster/form-styles";
import { RosterFormMessage } from "@/components/roster/roster-form-message";
import { Button } from "@/components/ui/button";
import { deriveMentionHandle } from "@/lib/students/derive-mention-handle";
import type { RosterStudentDisplay } from "@/lib/students/roster-students";

type ManualStudentEntryFormProps = {
  isFirstStudent: boolean;
  classGroupId: string;
  className: string;
  onStudentCreated: (student: RosterStudentDisplay) => void;
};

function normalizeHandleInput(value: string): string {
  return value.trim().replace(/^@+/, "").trim().toLowerCase();
}

export function ManualStudentEntryForm({
  isFirstStudent,
  classGroupId,
  className,
  onStudentCreated,
}: ManualStudentEntryFormProps) {
  const router = useRouter();
  const details = useRef<HTMLDetailsElement>(null);
  const [isPending, startTransition] = useTransition();
  const [displayName, setDisplayName] = useState("");
  const [mentionHandle, setMentionHandle] = useState("");
  const [schoolLocalId, setSchoolLocalId] = useState("");
  const [handleWasEdited, setHandleWasEdited] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  function handleDisplayNameChange(value: string): void {
    setDisplayName(value);
    setError(null);
    setSuccessMessage(null);

    if (!handleWasEdited) {
      setMentionHandle(deriveMentionHandle(value));
    }
  }

  function handleMentionHandleChange(value: string): void {
    setMentionHandle(normalizeHandleInput(value));
    setHandleWasEdited(true);
    setError(null);
    setSuccessMessage(null);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (!displayName.trim()) {
      setError("Display name is required.");
      return;
    }

    if (!mentionHandle.trim()) {
      if (details.current) details.current.open = true;
      setError("Handle is required.");
      return;
    }

    startTransition(async () => {
      const result = await createRosterStudent({
        displayName,
        mentionHandle,
        classGroupId,
        schoolLocalId: schoolLocalId.trim() || undefined,
      });

      if (!result.success) {
        if (details.current) details.current.open = true;
        setError(result.error);
        return;
      }

      setDisplayName("");
      setMentionHandle("");
      setSchoolLocalId("");
      setHandleWasEdited(false);
      setSuccessMessage("Student saved to your roster.");
      onStudentCreated(result.student);
      router.refresh();
    });
  }

  return (
    <form className="space-y-3" onSubmit={handleSubmit}>
      <div className="[overflow-wrap:anywhere]">
        <h2 className="font-display text-2xl font-semibold">
          {isFirstStudent ? "Add your first student" : "Add a student"}
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-fg-2">
          Use a fictional name for {className}. ClassTrace suggests a handle for Capture.
        </p>
      </div>

      <div className="flex max-w-2xl flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-52 space-y-1.5">
          <label
            htmlFor="student-display-name"
            className="label block text-fg-2"
          >
            Student name
          </label>
          <input
            id="student-display-name"
            name="displayName"
            type="text"
            value={displayName}
            onChange={(event) => handleDisplayNameChange(event.target.value)}
            className={ROSTER_INPUT_CLASS_NAME}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "student-entry-error" : undefined}
            autoComplete="off"
            disabled={isPending}
          />
        </div>
        <Button
          type="submit"
          className="rounded-full max-sm:w-full"
          disabled={isPending}
        >
          {isPending ? "Saving…" : "Add student"}
        </Button>
      </div>

      <details ref={details} className="group max-w-2xl">
        <summary className="-mx-1 flex max-w-full [overflow-wrap:anywhere] min-h-11 w-fit cursor-pointer list-none items-center gap-1 rounded-sm px-1 text-sm font-medium text-fg-2 outline-none transition-colors hover:text-fg focus-visible:ring-2 focus-visible:ring-live-bright focus-visible:ring-offset-2 focus-visible:ring-offset-base [&::-webkit-details-marker]:hidden">
          <ChevronRight
            className="size-3.5 transition-transform group-open:rotate-90"
            aria-hidden="true"
          />
          {mentionHandle ? `@${mentionHandle}` : "Mention handle"} · Optional details
        </summary>
        <div className="grid gap-3 pb-1 pt-2 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="student-mention-handle"
              className="label block text-fg-2"
            >
              Mention handle
            </label>
            <div className="flex min-h-11 rounded-md border border-line-2 bg-well focus-within:border-live-bright focus-within:ring-4 focus-within:ring-live-soft lg:min-h-10">
              <span className="flex items-center border-r border-line px-3 text-sm text-fg-2">
                @
              </span>
              <input
                id="student-mention-handle"
                name="mentionHandle"
                type="text"
                value={mentionHandle}
                onChange={(event) => handleMentionHandleChange(event.target.value)}
                className="min-w-0 flex-1 bg-transparent px-3 text-base lg:text-[15px] text-fg outline-none placeholder:text-fg-2 disabled:cursor-not-allowed disabled:opacity-50"
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "student-entry-error" : undefined}
                autoComplete="off"
                disabled={isPending}
              />
            </div>
            <p className="text-xs leading-relaxed text-fg-2">
              Change the handle only when the automatic one is not a good fit.
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="student-school-id"
              className="label block text-fg-2"
            >
              School/local ID
            </label>
            <input
              id="student-school-id"
              name="schoolLocalId"
              type="text"
              value={schoolLocalId}
              onChange={(event) => {
                setSchoolLocalId(event.target.value);
                setError(null);
                setSuccessMessage(null);
              }}
              className={ROSTER_INPUT_CLASS_NAME}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "student-entry-error" : undefined}
              autoComplete="off"
              disabled={isPending}
            />
            <p className="text-xs leading-relaxed text-fg-2">
              Leave blank if you do not use local IDs.
            </p>
          </div>
        </div>
      </details>

      {error ? (
        <RosterFormMessage id="student-entry-error" message={error} />
      ) : (
        <RosterFormMessage
          id="student-entry-status"
          message={successMessage}
          tone="status"
          className="min-h-0 text-sm"
        />
      )}
    </form>
  );
}
