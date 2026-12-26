import "server-only";

import { cache } from "react";
import { prisma } from "@/lib/db/prisma";
import { isUniqueConstraintError } from "@/lib/db/prisma-error";
import { captureOperationalError } from "@/lib/monitoring/capture-operational-error";
import {
  ActiveClassChangedError,
  writeWithActiveClass,
} from "@/lib/students/active-class-transaction";
import { normalizeMentionHandle } from "@/lib/students/normalize-mention-handle";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

const classGroupInclude = {
  classGroup: {
    select: {
      name: true,
      archivedAt: true,
    },
  },
} as const;

type RosterStudentListArgs = {
  where: {
    workspaceId: string;
    archivedAt: null;
  };
  orderBy: [{ displayName: "asc" }, { createdAt: "asc" }];
  include: typeof classGroupInclude;
};

type RosterStudentFindFirstArgs = {
  where: {
    workspaceId: string;
    id?: string;
    mentionHandle?: string;
    schoolLocalId?: string;
    archivedAt?: null;
  };
  include: typeof classGroupInclude;
};

type ClassGroupFindFirstArgs = {
  where: {
    id: string;
    workspaceId: string;
    archivedAt: null;
  };
  select: {
    id: true;
  };
};

type RosterStudentCreateArgs = {
  data: RosterStudentFields & { workspaceId: string };
  include: typeof classGroupInclude;
};

type RosterStudentUpdateManyArgs = {
  where: {
    id: string;
    workspaceId: string;
    archivedAt: null;
  };
  data: {
    displayName: string;
    mentionHandle: string;
    classGroupId: string;
    schoolLocalId?: string | null;
  };
};

type ClassGroupRecord = {
  id: string;
};

type RosterStudentRecord = {
  id: string;
  workspaceId: string;
  classGroupId: string | null;
  displayName: string;
  mentionHandle: string;
  schoolLocalId: string | null;
  createdAt: Date;
  updatedAt: Date;
  archivedAt: Date | null;
  classGroup: { name: string; archivedAt: Date | null } | null;
};

type UpdateManyResult = {
  count: number;
};

export type RosterStudentDatabase = {
  rosterStudent: {
    findMany(args: RosterStudentListArgs): Promise<RosterStudentRecord[]>;
    findFirst(args: RosterStudentFindFirstArgs): Promise<RosterStudentRecord | null>;
    create(args: RosterStudentCreateArgs): Promise<RosterStudentRecord>;
    updateMany(args: RosterStudentUpdateManyArgs): Promise<UpdateManyResult>;
  };
  classGroup: {
    findFirst(args: ClassGroupFindFirstArgs): Promise<ClassGroupRecord | null>;
  };
};

export type RosterStudentDisplay = {
  id: string;
  displayName: string;
  mentionHandle: string;
  schoolLocalId: string | null;
  classGroupId: string | null;
  classGroupName: string | null;
  hasActiveClass: boolean;
  createdAt: Date;
};

export type RosterStudentFields = {
  displayName: string;
  mentionHandle: string;
  classGroupId: string;
  schoolLocalId?: string;
};

export type SaveRosterStudentResult =
  | { success: true; student: RosterStudentDisplay }
  | RosterStudentFailure;

const rosterStudentDatabase: RosterStudentDatabase = {
  rosterStudent: {
    findMany: (args) => prisma.rosterStudent.findMany(args),
    findFirst: (args) => prisma.rosterStudent.findFirst(args),
    create: (args) =>
      writeWithActiveClass(args.data, (transaction) =>
        transaction.rosterStudent.create(args)
      ),
    updateMany: (args) =>
      writeWithActiveClass(
        {
          workspaceId: args.where.workspaceId,
          classGroupId: args.data.classGroupId,
        },
        (transaction) => transaction.rosterStudent.updateMany(args)
      ),
  },
  classGroup: {
    findFirst: (args) => prisma.classGroup.findFirst(args),
  },
};

export function toRosterStudentDisplay(
  record: Omit<RosterStudentRecord, "workspaceId" | "updatedAt" | "archivedAt">
): RosterStudentDisplay {
  return {
    id: record.id,
    displayName: record.displayName,
    mentionHandle: record.mentionHandle,
    schoolLocalId: record.schoolLocalId,
    classGroupId: record.classGroupId,
    classGroupName:
      record.classGroup && record.classGroup.archivedAt === null
        ? record.classGroup.name
        : null,
    hasActiveClass: Boolean(record.classGroupId && record.classGroup?.archivedAt === null),
    createdAt: record.createdAt,
  };
}

type RosterStudentFailure = { success: false; error: string };

const CLASS_NOT_FOUND = "This class could not be found in your workspace.";
const STUDENT_NOT_FOUND = "This student could not be found in your roster.";
const DUPLICATE_HANDLE = "A student with this handle already exists on your roster.";
const DUPLICATE_SCHOOL_LOCAL_ID =
  "A student with this school/local ID already exists on your roster.";

function failure(error: string): RosterStudentFailure {
  return { success: false, error };
}

function normalizeOptionalInput(value: string | undefined): string | undefined {
  const normalized = value?.trim();
  return normalized || undefined;
}

function uniqueConstraintIncludes(error: unknown, field: string): boolean {
  if (!isUniqueConstraintError(error) || !("meta" in error)) {
    return false;
  }

  const meta = error.meta;

  if (typeof meta !== "object" || meta === null || !("target" in meta)) {
    return false;
  }

  const target = meta.target;

  return Array.isArray(target) && target.includes(field);
}

function normalizeRosterStudentFields(
  input: RosterStudentFields
): { success: true; fields: RosterStudentFields } | RosterStudentFailure {
  const displayName = input.displayName.trim();

  if (!displayName) {
    return failure("Display name is required.");
  }

  if (displayName.length > INPUT_LIMITS.displayName) {
    return failure(
      `Display name must be ${INPUT_LIMITS.displayName} characters or fewer.`
    );
  }

  const normalizedHandle = normalizeMentionHandle(input.mentionHandle);

  if (!normalizedHandle.success) {
    return failure(normalizedHandle.error);
  }

  const classGroupId = normalizeOptionalInput(input.classGroupId);
  const schoolLocalId = normalizeOptionalInput(input.schoolLocalId);

  if (!classGroupId) {
    return failure("Choose a class before saving this student.");
  }

  if (classGroupId.length > INPUT_LIMITS.identifier) {
    return failure(CLASS_NOT_FOUND);
  }

  if (schoolLocalId && schoolLocalId.length > INPUT_LIMITS.schoolLocalId) {
    return failure(
      `School/local ID must be ${INPUT_LIMITS.schoolLocalId} characters or fewer.`
    );
  }

  return {
    success: true,
    fields: {
      displayName,
      mentionHandle: normalizedHandle.mentionHandle,
      classGroupId,
      schoolLocalId,
    },
  };
}

/** Checks the class and uniqueness rules. An updated student may keep its own values. */
async function findRosterConflict(
  workspaceId: string,
  fields: RosterStudentFields,
  database: RosterStudentDatabase,
  updatedStudentId?: string
): Promise<RosterStudentFailure | null> {
  const classGroup = await database.classGroup.findFirst({
    where: { id: fields.classGroupId, workspaceId, archivedAt: null },
    select: { id: true },
  });

  if (!classGroup) {
    return failure(CLASS_NOT_FOUND);
  }

  const handleOwner = await database.rosterStudent.findFirst({
    where: {
      workspaceId,
      mentionHandle: fields.mentionHandle,
      archivedAt: null,
    },
    include: classGroupInclude,
  });

  if (handleOwner && handleOwner.id !== updatedStudentId) {
    return failure(DUPLICATE_HANDLE);
  }

  if (fields.schoolLocalId) {
    const schoolLocalIdOwner = await database.rosterStudent.findFirst({
      where: { workspaceId, schoolLocalId: fields.schoolLocalId },
      include: classGroupInclude,
    });

    if (schoolLocalIdOwner && schoolLocalIdOwner.id !== updatedStudentId) {
      return failure(DUPLICATE_SCHOOL_LOCAL_ID);
    }
  }

  return null;
}

function toSaveFailure(
  operation: "roster.create" | "roster.update",
  error: unknown
): RosterStudentFailure {
  if (error instanceof ActiveClassChangedError) {
    return failure(CLASS_NOT_FOUND);
  }

  if (uniqueConstraintIncludes(error, "schoolLocalId")) {
    return failure(DUPLICATE_SCHOOL_LOCAL_ID);
  }

  if (isUniqueConstraintError(error)) {
    return failure(DUPLICATE_HANDLE);
  }

  captureOperationalError(operation, error);
  return failure("Failed to save student.");
}

// Layout and page share this workspace snapshot only for the current request.
export const getActiveRosterForWorkspace = cache(async (
  workspaceId: string,
  database: RosterStudentDatabase = rosterStudentDatabase
) => {
  const records = await database.rosterStudent.findMany({
    where: { workspaceId, archivedAt: null },
    orderBy: [{ displayName: "asc" }, { createdAt: "asc" }],
    include: classGroupInclude,
  });
  const students = records.map(toRosterStudentDisplay);
  return {
    students,
    readyForCapture: students.length > 0 && students.every((student) => student.hasActiveClass),
  };
});

export async function createRosterStudentForWorkspace(
  input: RosterStudentFields & { workspaceId: string },
  database: RosterStudentDatabase = rosterStudentDatabase
): Promise<SaveRosterStudentResult> {
  const normalized = normalizeRosterStudentFields(input);
  if (!normalized.success) return normalized;

  const conflict = await findRosterConflict(
    input.workspaceId,
    normalized.fields,
    database
  );
  if (conflict) return conflict;

  try {
    const student = await database.rosterStudent.create({
      data: { workspaceId: input.workspaceId, ...normalized.fields },
      include: classGroupInclude,
    });

    return { success: true, student: toRosterStudentDisplay(student) };
  } catch (error) {
    return toSaveFailure("roster.create", error);
  }
}

export async function updateRosterStudentForWorkspace(
  input: RosterStudentFields & { workspaceId: string; studentId: string },
  database: RosterStudentDatabase = rosterStudentDatabase
): Promise<SaveRosterStudentResult> {
  const studentId = normalizeOptionalInput(input.studentId);

  if (!studentId) {
    return failure("Choose a student before saving.");
  }

  if (studentId.length > INPUT_LIMITS.identifier) {
    return failure(STUDENT_NOT_FOUND);
  }

  const normalized = normalizeRosterStudentFields(input);
  if (!normalized.success) return normalized;

  const activeStudent = {
    id: studentId,
    workspaceId: input.workspaceId,
    archivedAt: null,
  };
  const existingStudent = await database.rosterStudent.findFirst({
    where: activeStudent,
    include: classGroupInclude,
  });

  if (!existingStudent) {
    return failure(STUDENT_NOT_FOUND);
  }

  const conflict = await findRosterConflict(
    input.workspaceId,
    normalized.fields,
    database,
    existingStudent.id
  );
  if (conflict) return conflict;

  try {
    const result = await database.rosterStudent.updateMany({
      where: activeStudent,
      data: {
        ...normalized.fields,
        schoolLocalId: normalized.fields.schoolLocalId ?? null,
      },
    });

    if (result.count !== 1) {
      return failure(STUDENT_NOT_FOUND);
    }

    const updatedStudent = await database.rosterStudent.findFirst({
      where: activeStudent,
      include: classGroupInclude,
    });

    if (!updatedStudent) {
      return failure(STUDENT_NOT_FOUND);
    }

    return { success: true, student: toRosterStudentDisplay(updatedStudent) };
  } catch (error) {
    return toSaveFailure("roster.update", error);
  }
}
