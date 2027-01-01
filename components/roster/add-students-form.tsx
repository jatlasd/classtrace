"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useId, useState, useTransition } from "react";
import { importRosterStudents } from "@/actions/roster";
import { StudentNamesField } from "@/components/roster/student-names-field";
import { Button } from "@/components/ui/button";
import {
  describeRosterImportErrors,
  parseRosterImport,
  type ExistingRosterImportStudent,
} from "@/lib/import/parse-roster-import";

export function AddStudentsForm({
  classGroupId,
  existingStudents,
}: {
  classGroupId: string;
  /** Everyone in the workspace, because an @ name can only be used once. */
  existingStudents: ExistingRosterImportStudent[];
}) {
  const router = useRouter();
  const id = useId();
  const [rosterText, setRosterText] = useState("");
  const [error, setError] = useState("");
  const [added, setAdded] = useState("");
  const [isPending, startTransition] = useTransition();

  function showError(message: string): void {
    setError(message);
    document.getElementById(`${id}-names`)?.focus();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setAdded("");
    if (!rosterText.trim()) {
      showError("Write at least one name.");
      return;
    }
    const roster = parseRosterImport(rosterText, existingStudents);
    if (roster.hasErrors) {
      showError(describeRosterImportErrors(roster));
      return;
    }

    startTransition(async () => {
      const result = await importRosterStudents({ rosterText, classGroupId });
      if (!result.success) {
        showError(
          result.preview.hasErrors
            ? describeRosterImportErrors(result.preview)
            : result.error
        );
        return;
      }
      setRosterText("");
      setAdded(
        roster.validRows.length === 1
          ? `${roster.validRows[0].displayName} was added.`
          : `${roster.validRows.length} students were added.`
      );
      router.refresh();
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby={`${id}-heading`}
      className="plate rounded-3xl p-5"
    >
      <h2 id={`${id}-heading`} className="font-display text-xl font-semibold">
        Add students
      </h2>
      <p className="mt-1 mb-4 text-sm text-fg-2">
        Use made-up students only during the beta.
      </p>
      <StudentNamesField
        id={`${id}-names`}
        value={rosterText}
        onChange={(value) => {
          setRosterText(value);
          setError("");
          setAdded("");
        }}
        existingStudents={existingStudents}
        error={error}
        disabled={isPending}
        placeholder={"Stacy\nRowan"}
        className="min-h-20!"
      >
        <p className="text-[13px] leading-relaxed text-fg-2">
          To choose the @ name or add a local ID, use commas: Mary, mary, M-104
        </p>
      </StudentNamesField>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          variant="solid"
          className="rounded-full"
          disabled={isPending}
        >
          {isPending ? "Adding…" : "Add to class"}
        </Button>
        <p role="status" className="text-sm font-medium [overflow-wrap:anywhere]">
          {added}
        </p>
      </div>
    </form>
  );
}
