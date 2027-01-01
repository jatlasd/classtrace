"use server";

import { revalidatePath } from "next/cache";
import { getCurrentWorkspace } from "@/lib/auth/get-current-workspace";
import {
  archiveClassGroupForWorkspace,
  type ArchiveClassGroupResult,
  createClassGroupForWorkspace,
  type ClassGroupMutationResult,
  renameClassGroupForWorkspace,
  restoreClassGroupForWorkspace,
  type RestoreClassGroupResult,
} from "@/lib/classes/class-groups";
import {
  createClassWithStudentsForWorkspace,
  type CreateClassWithStudentsResult,
} from "@/lib/classes/create-class-with-students";
import { captureOperationalError } from "@/lib/monitoring/capture-operational-error";
import { routes } from "@/lib/routes";

type ClassGroupIdInput = { classGroupId: string };

export async function createClassGroup(
  input: { name: string }
): Promise<ClassGroupMutationResult> {
  try {
    const workspace = await getCurrentWorkspace();
    const result = await createClassGroupForWorkspace({
      workspaceId: workspace.workspaceId,
      name: input.name,
    });

    if (result.success) {
      revalidatePath(routes.roster);
    }

    return result;
  } catch (error) {
    captureOperationalError("class.create", error);
    return { success: false, error: "Failed to save class." };
  }
}

export async function createClassWithStudents(
  input: { name: string; rosterText: string }
): Promise<CreateClassWithStudentsResult> {
  try {
    const workspace = await getCurrentWorkspace();
    const result = await createClassWithStudentsForWorkspace({
      workspaceId: workspace.workspaceId,
      name: input.name,
      rosterText: input.rosterText,
    });

    if (result.success) {
      revalidatePath(routes.roster);
      revalidatePath(routes.feed);
    }

    return result;
  } catch (error) {
    captureOperationalError("class.create", error);
    return { success: false, field: "name", error: "Failed to save class." };
  }
}

export async function renameClassGroup(
  input: ClassGroupIdInput & { name: string }
): Promise<ClassGroupMutationResult> {
  try {
    const workspace = await getCurrentWorkspace();
    const result = await renameClassGroupForWorkspace({
      workspaceId: workspace.workspaceId,
      classGroupId: input.classGroupId,
      name: input.name,
    });

    if (result.success) {
      revalidatePath(routes.roster);
    }

    return result;
  } catch (error) {
    captureOperationalError("class.rename", error);
    return { success: false, error: "Failed to rename class." };
  }
}

export async function archiveClassGroup(
  input: ClassGroupIdInput
): Promise<ArchiveClassGroupResult> {
  try {
    const workspace = await getCurrentWorkspace();
    const result = await archiveClassGroupForWorkspace({
      workspaceId: workspace.workspaceId,
      classGroupId: input.classGroupId,
    });

    if (result.success) {
      revalidatePath(routes.roster);
    }

    return result;
  } catch (error) {
    captureOperationalError("class.archive", error);
    return { success: false, error: "Failed to archive class." };
  }
}

export async function restoreClassGroup(
  input: ClassGroupIdInput
): Promise<RestoreClassGroupResult> {
  try {
    const workspace = await getCurrentWorkspace();
    const result = await restoreClassGroupForWorkspace({
      workspaceId: workspace.workspaceId,
      classGroupId: input.classGroupId,
    });

    if (result.success) {
      revalidatePath(routes.roster);
    }

    return result;
  } catch (error) {
    captureOperationalError("class.restore", error);
    return { success: false, error: "Failed to restore class." };
  }
}
