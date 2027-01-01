import "server-only";

import { normalizeClassName } from "@/lib/classes/class-groups";
import { prisma } from "@/lib/db/prisma";
import { isUniqueConstraintError } from "@/lib/db/prisma-error";
import { withSerializableTransactionRetry } from "@/lib/db/serializable-transaction";
import { Prisma } from "@/lib/generated/prisma/client";
import {
  parseRosterImport,
  type ExistingRosterImportStudent,
} from "@/lib/import/parse-roster-import";

type NewClassWithStudents = {
  workspaceId: string;
  name: string;
  nameKey: string;
  students: Array<{
    displayName: string;
    mentionHandle: string;
    schoolLocalId: string | null;
  }>;
};

export type ClassWithStudentsDatabase = {
  listExistingStudents(workspaceId: string): Promise<ExistingRosterImportStudent[]>;
  /** Saves the class and every student, or nothing. */
  createAtomically(input: NewClassWithStudents): Promise<{ classGroupId: string }>;
};

export type CreateClassWithStudentsResult =
  | { success: true; classGroupId: string; studentCount: number }
  | { success: false; field: "name" | "students"; error: string };

const classWithStudentsDatabase: ClassWithStudentsDatabase = {
  listExistingStudents: (workspaceId) =>
    prisma.rosterStudent.findMany({
      where: { workspaceId },
      select: { mentionHandle: true, schoolLocalId: true },
    }),
  createAtomically: ({ workspaceId, name, nameKey, students }) =>
    withSerializableTransactionRetry(() =>
      prisma.$transaction(
        async (transaction) => {
          const classGroup = await transaction.classGroup.create({
            data: { workspaceId, name, nameKey },
            select: { id: true },
          });
          await transaction.rosterStudent.createMany({
            data: students.map((student) => ({
              ...student,
              workspaceId,
              classGroupId: classGroup.id,
            })),
          });
          return { classGroupId: classGroup.id };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      )
    ),
};

/** A new teacher's first class, with everyone in it, in one step. */
export async function createClassWithStudentsForWorkspace(
  input: { workspaceId: string; name: unknown; rosterText: unknown },
  database: ClassWithStudentsDatabase = classWithStudentsDatabase
): Promise<CreateClassWithStudentsResult> {
  const normalized = normalizeClassName(input.name);
  if (!normalized.success) {
    return { success: false, field: "name", error: normalized.error };
  }

  const rosterText = typeof input.rosterText === "string" ? input.rosterText : "";
  const roster = parseRosterImport(
    rosterText,
    await database.listExistingStudents(input.workspaceId)
  );
  if (roster.hasErrors) {
    const [row] = roster.invalidRows;
    return {
      success: false,
      field: "students",
      error: row
        ? `Line ${row.rowNumber}: ${row.errors[0]}`
        : (roster.error ?? "Check the student names."),
    };
  }

  try {
    const { classGroupId } = await database.createAtomically({
      workspaceId: input.workspaceId,
      name: normalized.name,
      nameKey: normalized.nameKey,
      students: roster.validRows.map(
        ({ displayName, mentionHandle, schoolLocalId }) => ({
          displayName,
          mentionHandle,
          schoolLocalId,
        })
      ),
    });
    return { success: true, classGroupId, studentCount: roster.validRows.length };
  } catch (error) {
    if (!isUniqueConstraintError(error)) throw error;
    return {
      success: false,
      field: "name",
      error: "You already have a class or student with one of these names.",
    };
  }
}
