"use server";

import { revalidatePath } from "next/cache";
import { getCurrentWorkspace } from "@/lib/auth/get-current-workspace";
import { routes } from "@/lib/routes";
import {
  archiveRosterStudentForWorkspace,
  type ArchiveRosterStudentResult,
} from "@/lib/students/archive-roster-student";
import {
  deleteRosterStudentForWorkspace,
  type DeleteRosterStudentResult,
} from "@/lib/students/delete-roster-student";
import {
  restoreRosterStudentForWorkspace,
  type RestoreRosterStudentResult,
} from "@/lib/students/restore-roster-student";
import {
  createRosterStudentForWorkspace,
  type RosterStudentFields,
  type SaveRosterStudentResult,
  updateRosterStudentForWorkspace,
} from "@/lib/students/roster-students";
import {
  importRosterStudentsForWorkspace,
  type ImportRosterStudentsResult,
} from "@/lib/import/roster-import";
import { captureOperationalError } from "@/lib/monitoring/capture-operational-error";

type StudentIdInput = { studentId: string };

export async function createRosterStudent(
  input: RosterStudentFields
): Promise<SaveRosterStudentResult> {
  try {
    const workspace = await getCurrentWorkspace();
    const result = await createRosterStudentForWorkspace({
      workspaceId: workspace.workspaceId,
      displayName: input.displayName,
      mentionHandle: input.mentionHandle,
      classGroupId: input.classGroupId,
      schoolLocalId: input.schoolLocalId,
    });

    if (result.success) {
      revalidatePath(routes.roster);
      revalidatePath(routes.feed);
    }

    return result;
  } catch (error) {
    captureOperationalError("roster.create", error);
    return { success: false, error: "Failed to save student." };
  }
}

export async function importRosterStudents(
  input: { rosterText: string; classGroupId: string }
): Promise<ImportRosterStudentsResult> {
  try {
    const workspace = await getCurrentWorkspace();
    const result = await importRosterStudentsForWorkspace({
      workspaceId: workspace.workspaceId,
      rosterText: input.rosterText,
      classGroupId: input.classGroupId,
    });

    if (result.success) {
      revalidatePath(routes.roster);
      revalidatePath(routes.feed);
    }

    return result;
  } catch (error) {
    captureOperationalError("roster.import", error);
    return {
      success: false,
      error: "Failed to import roster.",
      preview: {
        rows: [],
        validRows: [],
        invalidRows: [],
        totalRows: 0,
        hasErrors: true,
        error: "Failed to import roster.",
      },
    };
  }
}

export async function updateRosterStudent(
  input: RosterStudentFields & StudentIdInput
): Promise<SaveRosterStudentResult> {
  try {
    const workspace = await getCurrentWorkspace();
    const result = await updateRosterStudentForWorkspace({
      workspaceId: workspace.workspaceId,
      studentId: input.studentId,
      displayName: input.displayName,
      mentionHandle: input.mentionHandle,
      classGroupId: input.classGroupId,
      schoolLocalId: input.schoolLocalId,
    });

    if (result.success) {
      revalidatePath(routes.roster);
      revalidatePath(routes.feed);
      revalidatePath(routes.student(result.student.id));
    }

    return result;
  } catch (error) {
    captureOperationalError("roster.update", error);
    return { success: false, error: "Failed to save student." };
  }
}

export async function archiveRosterStudent(
  input: StudentIdInput
): Promise<ArchiveRosterStudentResult> {
  try {
    const workspace = await getCurrentWorkspace();
    const result = await archiveRosterStudentForWorkspace({
      workspaceId: workspace.workspaceId,
      input,
    });

    if (result.success) {
      revalidatePath(routes.roster);
      revalidatePath(routes.feed);
      revalidatePath(routes.student(result.studentId));
    }

    return result;
  } catch (error) {
    captureOperationalError("roster.archive", error);
    return { success: false, error: "Failed to archive student." };
  }
}

export async function restoreRosterStudent(
  input: StudentIdInput & { classGroupId: string }
): Promise<RestoreRosterStudentResult> {
  try {
    const workspace = await getCurrentWorkspace();
    const result = await restoreRosterStudentForWorkspace({
      workspaceId: workspace.workspaceId,
      input,
    });

    if (result.success) {
      revalidatePath(routes.roster);
      revalidatePath(routes.feed);
      revalidatePath(routes.student(result.studentId));
    }

    return result;
  } catch (error) {
    captureOperationalError("roster.restore", error);
    return { success: false, error: "Failed to restore student." };
  }
}

export async function deleteRosterStudent(
  input: StudentIdInput
): Promise<DeleteRosterStudentResult> {
  try {
    const workspace = await getCurrentWorkspace();
    const result = await deleteRosterStudentForWorkspace({
      workspaceId: workspace.workspaceId,
      input,
    });

    if (result.success) {
      revalidatePath(routes.roster);
      revalidatePath(routes.feed);
      revalidatePath(routes.student(result.studentId));
    }

    return result;
  } catch (error) {
    captureOperationalError("roster.delete", error);
    return { success: false, error: "Failed to delete student." };
  }
}
