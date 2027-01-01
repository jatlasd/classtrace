import type { ReactNode } from "react";
import { Textarea } from "@/components/ui/textarea";
import {
  parseRosterImport,
  type ExistingRosterImportStudent,
} from "@/lib/import/parse-roster-import";
import { cn } from "@/lib/utils";

const MAX_NAMED_HANDLES = 4;

function describeHandles(
  rosterText: string,
  existingStudents?: ExistingRosterImportStudent[]
): string {
  const handles = parseRosterImport(rosterText, existingStudents)
    .rows.map((row) => row.mentionHandle)
    .filter(Boolean);
  if (handles.length === 0) {
    return "Each one gets a short @ name to use in notes.";
  }
  const named = handles.slice(0, MAX_NAMED_HANDLES).map((handle) => `@${handle}`);
  const more = handles.length - named.length;
  return `In notes you’ll write ${named.join(", ")}${more > 0 ? ` and ${more} more` : ""}.`;
}

/** One box for one student or a whole class, a name on each line. */
export function StudentNamesField({
  id,
  value,
  onChange,
  existingStudents,
  error,
  disabled,
  placeholder = "Stacy\nRowan\nTessa",
  className,
  children,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  /** Students whose @ names are taken. */
  existingStudents?: ExistingRosterImportStudent[];
  error?: string;
  disabled: boolean;
  placeholder?: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="label block text-fg-2">
        Students, one per line
      </label>
      <Textarea
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        disabled={disabled}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : `${id}-handles`}
        className={cn("max-h-64 min-h-32! py-2.5! leading-7", className)}
      />
      <p
        id={`${id}-handles`}
        className="text-[13px] leading-relaxed text-fg-2 [overflow-wrap:anywhere]"
      >
        {describeHandles(value, existingStudents)}
      </p>
      {children}
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="whitespace-pre-line text-sm leading-relaxed text-danger [overflow-wrap:anywhere]"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
