import { deriveMentionHandle } from "@/lib/students/derive-mention-handle";
import { normalizeMentionHandle } from "@/lib/students/normalize-mention-handle";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

export type ExistingRosterImportStudent = {
  mentionHandle: string;
  schoolLocalId: string | null;
};

export type RosterImportPreviewRow = {
  rowNumber: number;
  originalText: string;
  displayName: string;
  mentionHandle: string;
  schoolLocalId: string | null;
  errors: string[];
};

export type RosterImportPreview = {
  rows: RosterImportPreviewRow[];
  validRows: RosterImportPreviewRow[];
  invalidRows: RosterImportPreviewRow[];
  totalRows: number;
  hasErrors: boolean;
  error: string | null;
};

function splitRosterImportLine(line: string): string[] {
  const delimiter = line.includes("\t") ? "\t" : ",";
  return line.split(delimiter).map((part) => part.trim());
}

function normalizeOptionalSchoolLocalId(value: string | undefined): string | null {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}

/**
 * "Nina Reyes" and "Nina Soto" both shorten to @nina. Each gets their last
 * initial instead, so a note can never be filed to the wrong one by default.
 */
function suggestHandle(
  displayName: string,
  isTaken: (handle: string) => boolean
): string {
  const handle = deriveMentionHandle(displayName);
  if (!isTaken(handle)) return handle;
  const otherNames = displayName.trim().split(/\s+/).slice(1);
  return handle + deriveMentionHandle(otherNames.at(-1) ?? "").slice(0, 1);
}

function countValues(values: string[]): Map<string, number> {
  const counts = new Map<string, number>();

  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }

  return counts;
}

export function parseRosterImport(
  rosterText: string,
  existingStudents: ExistingRosterImportStudent[] = []
): RosterImportPreview {
  if (rosterText.length > INPUT_LIMITS.rosterImportText) {
    return {
      rows: [],
      validRows: [],
      invalidRows: [],
      totalRows: 0,
      hasErrors: true,
      error: `Roster import must be ${INPUT_LIMITS.rosterImportText.toLocaleString()} characters or fewer.`,
    };
  }

  const lines = rosterText
    .split(/\r?\n/)
    .map((line, index) => ({ text: line.trim(), rowNumber: index + 1 }))
    .filter((line) => line.text.length > 0);

  if (lines.length === 0) {
    return {
      rows: [],
      validRows: [],
      invalidRows: [],
      totalRows: 0,
      hasErrors: true,
      error: "No students found. Paste one student per line.",
    };
  }

  if (lines.length > INPUT_LIMITS.rosterImportRows) {
    return {
      rows: [],
      validRows: [],
      invalidRows: [],
      totalRows: lines.length,
      hasErrors: true,
      error: `Import ${INPUT_LIMITS.rosterImportRows} students or fewer at a time.`,
    };
  }

  const existingHandles = new Set(
    existingStudents.map((student) => student.mentionHandle.toLowerCase())
  );
  const existingSchoolLocalIds = new Set(
    existingStudents
      .map((student) => student.schoolLocalId?.trim())
      .filter((schoolLocalId): schoolLocalId is string => Boolean(schoolLocalId))
  );

  const splitLines = lines.map((line) => ({
    ...line,
    columns: splitRosterImportLine(line.text),
  }));
  const firstNameCounts = countValues(
    splitLines
      .filter(({ columns }) => !columns[1])
      .map(({ columns }) => deriveMentionHandle(columns[0] ?? ""))
  );
  const suppliedHandles = new Set(
    splitLines.map(({ columns }) => columns[1]?.replace(/^@+/, "").toLowerCase())
  );
  const isHandleTaken = (handle: string) =>
    existingHandles.has(handle) ||
    suppliedHandles.has(handle) ||
    (firstNameCounts.get(handle) ?? 0) > 1;

  const rows = splitLines.map(({ columns, ...line }): RosterImportPreviewRow => {
    const errors: string[] = [];
    const displayName = columns[0]?.trim() ?? "";
    const suppliedHandle = columns[1]?.trim();
    const handleInput =
      suppliedHandle || suggestHandle(displayName, isHandleTaken);
    const normalizedHandle = normalizeMentionHandle(handleInput);
    const schoolLocalId = normalizeOptionalSchoolLocalId(columns[2]);

    if (line.text.length > INPUT_LIMITS.rosterImportLine) {
      errors.push(
        `Each import row must be ${INPUT_LIMITS.rosterImportLine.toLocaleString()} characters or fewer.`
      );
    }

    if (columns.length > 3) {
      errors.push("This row has too many columns.");
    }

    if (!displayName) {
      errors.push("Student name is required.");
    } else if (displayName.length > INPUT_LIMITS.displayName) {
      errors.push(
        `Student name must be ${INPUT_LIMITS.displayName} characters or fewer.`
      );
    }

    if (!normalizedHandle.success) {
      errors.push(normalizedHandle.error);
    }

    if (
      schoolLocalId &&
      schoolLocalId.length > INPUT_LIMITS.schoolLocalId
    ) {
      errors.push(
        `School/local ID must be ${INPUT_LIMITS.schoolLocalId} characters or fewer.`
      );
    }

    return {
      rowNumber: line.rowNumber,
      originalText: line.text,
      displayName,
      mentionHandle: normalizedHandle.success ? normalizedHandle.mentionHandle : "",
      schoolLocalId,
      errors,
    };
  });

  const handleCounts = countValues(
    rows.map((row) => row.mentionHandle).filter((handle) => handle.length > 0)
  );
  const schoolLocalIdCounts = countValues(
    rows
      .map((row) => row.schoolLocalId)
      .filter((schoolLocalId): schoolLocalId is string => Boolean(schoolLocalId))
  );

  const rowsWithDuplicateErrors = rows.map((row): RosterImportPreviewRow => {
    const errors = [...row.errors];

    if (row.mentionHandle) {
      if ((handleCounts.get(row.mentionHandle) ?? 0) > 1) {
        errors.push(
          `@${row.mentionHandle} is on this list twice. Change one of the names or remove it.`
        );
      }

      if (existingHandles.has(row.mentionHandle)) {
        errors.push(
          `@${row.mentionHandle} is already on your roster. Change this name or remove the line.`
        );
      }
    }

    if (row.schoolLocalId) {
      if ((schoolLocalIdCounts.get(row.schoolLocalId) ?? 0) > 1) {
        errors.push("This school/local ID appears more than once in the import.");
      }

      if (existingSchoolLocalIds.has(row.schoolLocalId)) {
        errors.push(
          "A student with this school/local ID already exists on your roster."
        );
      }
    }

    return { ...row, errors };
  });

  const invalidRows = rowsWithDuplicateErrors.filter((row) => row.errors.length > 0);
  const validRows = rowsWithDuplicateErrors.filter((row) => row.errors.length === 0);

  return {
    rows: rowsWithDuplicateErrors,
    validRows,
    invalidRows,
    totalRows: rowsWithDuplicateErrors.length,
    hasErrors: invalidRows.length > 0,
    error: invalidRows.length > 0 ? "Fix the highlighted rows before saving." : null,
  };
}

const MAX_DESCRIBED_ERRORS = 3;

/** What to fix, by line, in a list that cannot be saved. */
export function describeRosterImportErrors({
  invalidRows,
  error,
}: RosterImportPreview): string {
  if (invalidRows.length === 0) return error ?? "Check the student names.";
  const lines = invalidRows
    .slice(0, MAX_DESCRIBED_ERRORS)
    .map(({ rowNumber, errors }) => `Line ${rowNumber}: ${errors[0]}`);
  const more = invalidRows.length - lines.length;
  if (more > 0) lines.push(`${more} more to fix.`);
  return lines.join("\n");
}
