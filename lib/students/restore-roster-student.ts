import "server-only";

import { prisma } from "@/lib/db/prisma";
import {
  ActiveClassChangedError,
  writeWithActiveClass,
} from "@/lib/students/active-class-transaction";
import { captureOperationalError } from "@/lib/monitoring/capture-operational-error";
import { normalizeIdentifier } from "@/lib/validation/normalize-identifier";

export type RestoreRosterStudentInput = {
  studentId: string;
  classGroupId: string;
};

export type RestoreRosterStudentResult =
  { success: true; studentId: string } | { success: false; error: string };

const unavailableStudent = {
  success: false,
  error: "This archived student could not be found.",
} as const;
const unavailableClass = {
  success: false,
  error: "Choose an active class before restoring this student.",
} as const;

export async function restoreRosterStudentForWorkspace({
  workspaceId,
  input,
}: {
  workspaceId: string;
  input: RestoreRosterStudentInput;
}): Promise<RestoreRosterStudentResult> {
  const studentId = normalizeIdentifier(input.studentId);
  const classGroupId = normalizeIdentifier(input.classGroupId);

  if (!studentId) {
    return {
      success: false,
      error: "Choose a student before restoring.",
    };
  }

  if (!classGroupId) return unavailableClass;

  const archivedStudent = {
    id: studentId,
    workspaceId,
    archivedAt: { not: null },
  };
  try {
    const student = await prisma.rosterStudent.findFirst({
      where: archivedStudent,
      select: { id: true },
    });
    if (!student) return unavailableStudent;

    const result = await writeWithActiveClass(
      { workspaceId, classGroupId },
      (transaction) =>
        transaction.rosterStudent.updateMany({
          where: archivedStudent,
          data: { archivedAt: null, classGroupId },
        })
    );
    if (result.count !== 1) return unavailableStudent;

    return { success: true, studentId };
  } catch (error) {
    if (error instanceof ActiveClassChangedError) return unavailableClass;
    captureOperationalError("roster.restore", error);
    return {
      success: false,
      error: "Failed to restore student.",
    };
  }
}
