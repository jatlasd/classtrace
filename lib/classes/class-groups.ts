import "server-only";

import { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import { isUniqueConstraintError } from "@/lib/db/prisma-error";
import { withSerializableTransactionRetry } from "@/lib/db/serializable-transaction";
import { captureOperationalError } from "@/lib/monitoring/capture-operational-error";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";
import { normalizeIdentifier } from "@/lib/validation/normalize-identifier";

type SortOrder = "asc" | "desc";

type ClassGroupRecord = {
  id: string;
  workspaceId: string;
  name: string;
  nameKey: string;
  createdAt: Date;
  updatedAt: Date;
  archivedAt: Date | null;
};

type ClassGroupListArgs = {
  where: {
    workspaceId: string;
    archivedAt: null | { not: null };
  };
  orderBy: Array<{ name?: SortOrder; createdAt?: SortOrder }>;
};

type ClassGroupFindFirstArgs = {
  where: {
    workspaceId: string;
    id?: string;
    nameKey?: string;
    archivedAt?: null | { not: null };
  };
};

type ClassGroupCreateArgs = {
  data: {
    workspaceId: string;
    name: string;
    nameKey: string;
  };
};

type ClassGroupUpdateManyArgs = {
  where: {
    id: string;
    workspaceId: string;
    archivedAt: null | { not: null };
  };
  data: {
    name?: string;
    nameKey?: string;
    archivedAt?: Date | null;
  };
};

type RosterStudentCountArgs = {
  where: {
    workspaceId: string;
    archivedAt: null;
    classGroupId: string;
  };
};

type UpdateManyResult = {
  count: number;
};

export type ClassGroupsDatabase = {
  classGroup: {
    findMany(args: ClassGroupListArgs): Promise<ClassGroupRecord[]>;
    findFirst(args: ClassGroupFindFirstArgs): Promise<ClassGroupRecord | null>;
    create(args: ClassGroupCreateArgs): Promise<ClassGroupRecord>;
    updateMany(args: ClassGroupUpdateManyArgs): Promise<UpdateManyResult>;
  };
  rosterStudent: {
    count(args: RosterStudentCountArgs): Promise<number>;
  };
};

export type ClassGroupDisplay = {
  id: string;
  name: string;
  createdAt: Date;
  archivedAt: Date | null;
};

export type ClassGroupMutationResult =
  | { success: true; classGroup: ClassGroupDisplay }
  | { success: false; error: string };

export type ArchiveClassGroupResult =
  | { success: true; classGroupId: string }
  | { success: false; error: string };

export type RestoreClassGroupResult =
  | { success: true; classGroupId: string }
  | { success: false; error: string };

class ActiveStudentsChangedError extends Error {}

const classGroupsDatabase: ClassGroupsDatabase = {
  classGroup: {
    findMany: (args) => prisma.classGroup.findMany(args),
    findFirst: (args) => prisma.classGroup.findFirst(args),
    create: (args) => prisma.classGroup.create(args),
    updateMany: (args) => {
      if (!args.data.archivedAt) {
        return prisma.classGroup.updateMany(args);
      }

      return withSerializableTransactionRetry(() =>
        prisma.$transaction(
          async (transaction) => {
            const activeStudentCount = await transaction.rosterStudent.count({
              where: {
                workspaceId: args.where.workspaceId,
                classGroupId: args.where.id,
                archivedAt: null,
              },
            });

            if (activeStudentCount > 0) {
              throw new ActiveStudentsChangedError();
            }

            return transaction.classGroup.updateMany(args);
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
        )
      );
    },
  },
  rosterStudent: {
    count: (args) => prisma.rosterStudent.count(args),
  },
};

function toClassGroupDisplay(record: ClassGroupRecord): ClassGroupDisplay {
  return {
    id: record.id,
    name: record.name,
    createdAt: record.createdAt,
    archivedAt: record.archivedAt,
  };
}

export function normalizeClassName(
  value: unknown
): { success: true; name: string; nameKey: string } | { success: false; error: string } {
  if (typeof value !== "string") {
    return { success: false, error: "Class name is required." };
  }

  const name = value.trim().replace(/\s+/g, " ");

  if (!name) {
    return { success: false, error: "Class name is required." };
  }

  if (name.length > INPUT_LIMITS.className) {
    return {
      success: false,
      error: `Class name must be ${INPUT_LIMITS.className} characters or fewer.`,
    };
  }

  return {
    success: true,
    name,
    nameKey: name.toLowerCase(),
  };
}

async function findDuplicateClassName(
  workspaceId: string,
  nameKey: string,
  database: ClassGroupsDatabase
): Promise<ClassGroupRecord | null> {
  return database.classGroup.findFirst({
    where: {
      workspaceId,
      nameKey,
    },
  });
}

export async function listActiveClassGroupsForWorkspace(
  workspaceId: string,
  database: ClassGroupsDatabase = classGroupsDatabase
): Promise<ClassGroupDisplay[]> {
  const classGroups = await database.classGroup.findMany({
    where: { workspaceId, archivedAt: null },
    orderBy: [{ name: "asc" }, { createdAt: "asc" }],
  });

  return classGroups.map(toClassGroupDisplay);
}

export async function listArchivedClassGroupsForWorkspace(
  workspaceId: string,
  database: ClassGroupsDatabase = classGroupsDatabase
): Promise<ClassGroupDisplay[]> {
  const classGroups = await database.classGroup.findMany({
    where: { workspaceId, archivedAt: { not: null } },
    orderBy: [{ name: "asc" }, { createdAt: "asc" }],
  });

  return classGroups.map(toClassGroupDisplay);
}

export async function createClassGroupForWorkspace(
  input: { workspaceId: string; name: string },
  database: ClassGroupsDatabase = classGroupsDatabase
): Promise<ClassGroupMutationResult> {
  const normalizedName = normalizeClassName(input.name);

  if (!normalizedName.success) {
    return normalizedName;
  }

  const duplicate = await findDuplicateClassName(
    input.workspaceId,
    normalizedName.nameKey,
    database
  );

  if (duplicate) {
    return {
      success: false,
      error: "A class with this name already exists.",
    };
  }

  try {
    const classGroup = await database.classGroup.create({
      data: {
        workspaceId: input.workspaceId,
        name: normalizedName.name,
        nameKey: normalizedName.nameKey,
      },
    });

    return { success: true, classGroup: toClassGroupDisplay(classGroup) };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return {
        success: false,
        error: "A class with this name already exists.",
      };
    }

    captureOperationalError("class.create", error);
    return { success: false, error: "Failed to save class." };
  }
}

export async function renameClassGroupForWorkspace(
  input: { workspaceId: string; classGroupId: string; name: string },
  database: ClassGroupsDatabase = classGroupsDatabase
): Promise<ClassGroupMutationResult> {
  const classGroupId = normalizeIdentifier(input.classGroupId);

  if (!classGroupId) {
    return { success: false, error: "Choose a class before renaming." };
  }

  const normalizedName = normalizeClassName(input.name);

  if (!normalizedName.success) {
    return normalizedName;
  }

  try {
    const classGroup = await database.classGroup.findFirst({
      where: {
        id: classGroupId,
        workspaceId: input.workspaceId,
        archivedAt: null,
      },
    });

    if (!classGroup) {
      return {
        success: false,
        error: "This class could not be found in your workspace.",
      };
    }

    const duplicate = await findDuplicateClassName(
      input.workspaceId,
      normalizedName.nameKey,
      database
    );

    if (duplicate && duplicate.id !== classGroup.id) {
      return {
        success: false,
        error: "A class with this name already exists.",
      };
    }

    const result = await database.classGroup.updateMany({
      where: {
        id: classGroup.id,
        workspaceId: input.workspaceId,
        archivedAt: null,
      },
      data: {
        name: normalizedName.name,
        nameKey: normalizedName.nameKey,
      },
    });

    if (result.count !== 1) {
      return {
        success: false,
        error: "This class could not be found in your workspace.",
      };
    }

    return {
      success: true,
      classGroup: {
        id: classGroup.id,
        name: normalizedName.name,
        createdAt: classGroup.createdAt,
        archivedAt: null,
      },
    };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return {
        success: false,
        error: "A class with this name already exists.",
      };
    }

    captureOperationalError("class.rename", error);
    return { success: false, error: "Failed to rename class." };
  }
}

export async function archiveClassGroupForWorkspace(
  input: { workspaceId: string; classGroupId: string; now?: Date },
  database: ClassGroupsDatabase = classGroupsDatabase
): Promise<ArchiveClassGroupResult> {
  const classGroupId = normalizeIdentifier(input.classGroupId);

  if (!classGroupId) {
    return { success: false, error: "Choose a class before archiving." };
  }

  try {
    const classGroup = await database.classGroup.findFirst({
      where: {
        id: classGroupId,
        workspaceId: input.workspaceId,
        archivedAt: null,
      },
    });

    if (!classGroup) {
      return {
        success: false,
        error: "This class could not be found in your workspace.",
      };
    }

    const activeStudentCount = await database.rosterStudent.count({
      where: {
        workspaceId: input.workspaceId,
        classGroupId: classGroup.id,
        archivedAt: null,
      },
    });

    if (activeStudentCount > 0) {
      return {
        success: false,
        error: "Move active students out of this class before archiving it.",
      };
    }

    const result = await database.classGroup.updateMany({
      where: {
        id: classGroup.id,
        workspaceId: input.workspaceId,
        archivedAt: null,
      },
      data: {
        archivedAt: input.now ?? new Date(),
      },
    });

    if (result.count !== 1) {
      return {
        success: false,
        error: "This class could not be found in your workspace.",
      };
    }

    return { success: true, classGroupId: classGroup.id };
  } catch (error) {
    if (error instanceof ActiveStudentsChangedError) {
      return {
        success: false,
        error: "Move active students out of this class before archiving it.",
      };
    }

    captureOperationalError("class.archive", error);
    return { success: false, error: "Failed to archive class." };
  }
}

export async function restoreClassGroupForWorkspace(
  input: { workspaceId: string; classGroupId: string },
  database: ClassGroupsDatabase = classGroupsDatabase
): Promise<RestoreClassGroupResult> {
  const classGroupId = normalizeIdentifier(input.classGroupId);

  if (!classGroupId) {
    return { success: false, error: "Choose a class before restoring." };
  }

  try {
    const classGroup = await database.classGroup.findFirst({
      where: {
        id: classGroupId,
        workspaceId: input.workspaceId,
        archivedAt: { not: null },
      },
    });

    if (!classGroup) {
      return {
        success: false,
        error: "This archived class could not be found in your workspace.",
      };
    }

    const result = await database.classGroup.updateMany({
      where: {
        id: classGroup.id,
        workspaceId: input.workspaceId,
        archivedAt: { not: null },
      },
      data: { archivedAt: null },
    });

    if (result.count !== 1) {
      return {
        success: false,
        error: "This archived class could not be found in your workspace.",
      };
    }

    return { success: true, classGroupId: classGroup.id };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return {
        success: false,
        error: "An active class with this name already exists.",
      };
    }

    captureOperationalError("class.restore", error);
    return { success: false, error: "Failed to restore class." };
  }
}
