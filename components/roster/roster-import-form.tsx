"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState, useTransition } from "react";
import { importRosterStudents } from "@/actions/roster";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  parseRosterImport,
  type ExistingRosterImportStudent,
  type RosterImportPreview,
} from "@/lib/import/parse-roster-import";

type RosterImportFormProps = {
  existingStudents: ExistingRosterImportStudent[];
  classGroupId: string;
  className: string;
};

function PreviewRow({ row }: { row: RosterImportPreview["rows"][number] }) {
  const isValid = row.errors.length === 0;

  return (
    <li className="px-3 py-3 [overflow-wrap:anywhere]">
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3">
        <p className="label text-fg-3">Row {row.rowNumber}</p>
        <div className="min-w-0">
          <p className="label block text-fg-2">{row.displayName || "Missing student name"}</p>
          <div className="mt-1 flex flex-wrap gap-1.5 text-xs text-fg-2">
            {row.mentionHandle ? <span>@{row.mentionHandle}</span> : null}
            {row.schoolLocalId ? <span>ID: {row.schoolLocalId}</span> : null}
          </div>
        </div>
        <span
          className={`label rounded-md px-2 py-0.5 ${isValid ? "bg-well text-fg-2" : "bg-danger-soft text-danger"}`}
        >
          {isValid ? "Ready" : "Fix"}
        </span>
      </div>
      {row.errors.length > 0 ? (
        <ul className="mt-2 space-y-1">
          {row.errors.map((error) => (
            <li key={error} className="text-sm leading-relaxed text-danger">
              {error}
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function RosterImportForm({
  existingStudents,
  classGroupId,
  className,
}: RosterImportFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [rosterText, setRosterText] = useState("");
  const [preview, setPreview] = useState<RosterImportPreview | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const canSave = Boolean(preview && preview.totalRows > 0 && !preview.hasErrors);

  function handlePreview(): void {
    const nextPreview = parseRosterImport(rosterText, existingStudents);
    setPreview(nextPreview);
    setStatusMessage(
      nextPreview.hasErrors
        ? nextPreview.error
        : `${nextPreview.validRows.length} ${nextPreview.validRows.length === 1 ? "student" : "students"} ready to save.`
    );
  }

  function handleClear(): void {
    setRosterText("");
    setPreview(null);
    setStatusMessage(null);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!canSave || isPending) return;

    const nextPreview = parseRosterImport(rosterText, existingStudents);
    setPreview(nextPreview);

    if (nextPreview.hasErrors) {
      setStatusMessage(nextPreview.error);
      return;
    }

    startTransition(async () => {
      const result = await importRosterStudents({ rosterText, classGroupId });

      if (!result.success) {
        setPreview(result.preview);
        setStatusMessage(result.error);
        return;
      }

      setRosterText("");
      setPreview(null);
      setStatusMessage(
        `${result.importedCount} ${
          result.importedCount === 1 ? "student" : "students"
        } added to ${className}.`
      );
      router.refresh();
    });
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <p className="text-sm leading-relaxed text-fg-2 [overflow-wrap:anywhere]">
        Add one fictional student per line to {className}. Separate the name, optional handle
        and local ID with commas or tabs.
      </p>

      <div className="space-y-1.5">
        <label htmlFor="roster-import-text" className="label block text-fg-2">
          Roster list
        </label>
        <Textarea
          id="roster-import-text"
          value={rosterText}
          onChange={(event) => {
            setRosterText(event.target.value);
            setPreview(null);
            setStatusMessage(null);
          }}
          className="min-h-36! max-h-64 py-3! leading-relaxed"
          placeholder={"Jeremy\nStacy, stacy\nMary, mary, M-104"}
          disabled={isPending}
          aria-invalid={preview?.hasErrors}
          aria-describedby="import-status"
        />
      </div>
      <div
        id="import-status"
        role="status"
        className={preview?.hasErrors ? "text-sm text-danger" : "text-sm text-fg-2"}
      >
        {statusMessage ?? "Preview the list to check for duplicates before saving."}
      </div>
      {preview?.rows.length ? (
        <ul
          aria-label="Import preview"
          tabIndex={0}
          className="focus-ring max-h-72 divide-y divide-line overflow-y-auto rounded-lg border border-line"
        >
          {preview.rows.map((row) => (
            <PreviewRow key={row.rowNumber} row={row} />
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="solid"
          className="rounded-full"
          onClick={handlePreview}
          disabled={isPending || !rosterText.trim()}
        >
          Preview
        </Button>
        {canSave ? (
          <Button type="submit" className="rounded-full" disabled={isPending}>
            {isPending ? "Saving…" : "Save import"}
          </Button>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          className="rounded-full"
          onClick={handleClear}
          disabled={isPending || !rosterText}
        >
          Clear
        </Button>
      </div>
    </form>
  );
}
