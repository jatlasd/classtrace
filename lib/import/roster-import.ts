import "server-only";

import { prisma } from "@/lib/db/prisma";
import { isUniqueConstraintError } from "@/lib/db/prisma-error";
import {
  parseRosterImport,
  type ExistingRosterImportStudent,
  type RosterImportPreview,
} from "@/lib/import/parse-roster-import";
import { captureOperationalError } from "@/lib/monitoring/capture-operational-error";
import {
  ActiveClassChangedError,
  writeWithActiveClass,
} from "@/lib/students/active-class-transaction";
import {
  toRosterStudentDisplay,
  type RosterStudentDisplay,
} from "@/lib/students/roster-students";
import { normalizeIdentifier } from "@/lib/validation/normalize-identifier";

type RosterStudentImportRecord = {
  id: string;
  displayName: string;
  mentionHandle: string;
  schoolLocalId: string | null;
  classGroupId: string | null;
  classGroup: { name: string; archivedAt: Date | null } | null;
  createdAt: Date;
};

type ClassGroupImportRecord = {
  id: string;
  name: string;
};

type RosterImportFindManyArgs = {
  where: {
    workspaceId: string;
  };
  select: {
    mentionHandle: true;
    schoolLocalId: true;
  };
};

type RosterStudentCreateInput = {
  workspaceId: string;
  classGroupId: string;
  displayName: string;
  mentionHandle: string;
  schoolLocalId?: string;
};

type ClassGroupFindFirstArgs = {
  where: {
    id: string;
    workspaceId: string;
    archivedAt: null;
  };
  select: {
    id: true;
    name: true;
  };
};

type RosterImportDatabase = {
  listExistingStudents(args: RosterImportFindManyArgs): Promise<ExistingRosterImportStudent[]>;
  findActiveClassGroup(args: ClassGroupFindFirstArgs): Promise<ClassGroupImportRecord | null>;
  createStudentsAtomically(input: RosterStudentCreateInput[]): Promise<RosterStudentImportRecord[]>;
};

export type ImportRosterStudentsInput = {
  workspaceId: string;
  classGroupId: string;
  rosterText: string;
};

export type ImportRosterStudentsResult =
  | {
      success: true;
      students: RosterStudentDisplay[];
      importedCount: number;
    }
  | {
      success: false;
      preview: RosterImportPreview;
      error: string;
    };

const rosterImportDatabase: RosterImportDatabase = {
  listExistingStudents: (args) => prisma.rosterStudent.findMany(args),
  findActiveClassGroup: (args) => prisma.classGroup.findFirst(args),
  createStudentsAtomically: async (input) => {
    const [firstStudent] = input;
    if (!firstStudent) return [];

    return writeWithActiveClass(firstStudent, async (transaction) => {
      const students: RosterStudentImportRecord[] = [];
      for (const student of input) {
        students.push(
          await transaction.rosterStudent.create({
            data: student,
            include: {
              classGroup: { select: { name: true, archivedAt: true } },
            },
          })
        );
      }
      return students;
    });
  },
};

function buildImportFailure(
  preview: RosterImportPreview,
  error: string
): ImportRosterStudentsResult {
  return {
    success: false,
    preview,
    error,
  };
}

export async function importRosterStudentsForWorkspace(
  input: ImportRosterStudentsInput,
  database: RosterImportDatabase = rosterImportDatabase
): Promise<ImportRosterStudentsResult> {
  const preflight = parseRosterImport(input.rosterText, []);
  if (preflight.hasErrors) {
    return buildImportFailure(
      preflight,
      preflight.error ?? "Fix the highlighted rows before saving."
    );
  }

  const classGroupId = normalizeIdentifier(input.classGroupId);
  const classGroup = classGroupId
    ? await database.findActiveClassGroup({
        where: {
          id: classGroupId,
          workspaceId: input.workspaceId,
          archivedAt: null,
        },
        select: {
          id: true,
          name: true,
        },
      })
    : null;

  if (!classGroup) {
    return buildImportFailure(
      preflight,
      "Choose a class before importing students."
    );
  }

  const existingStudents = await database.listExistingStudents({
    where: { workspaceId: input.workspaceId },
    select: { mentionHandle: true, schoolLocalId: true },
  });
  const preview = parseRosterImport(input.rosterText, existingStudents);

  if (preview.hasErrors) {
    return buildImportFailure(
      preview,
      preview.error ?? "Fix the highlighted rows before saving."
    );
  }

  const studentsToCreate = preview.validRows.map((row) => ({
    workspaceId: input.workspaceId,
    classGroupId: classGroup.id,
    displayName: row.displayName,
    mentionHandle: row.mentionHandle,
    schoolLocalId: row.schoolLocalId ?? undefined,
  }));

  try {
    const students = await database.createStudentsAtomically(studentsToCreate);

    return {
      success: true,
      students: students.map(toRosterStudentDisplay),
      importedCount: students.length,
    };
  } catch (error) {
    if (error instanceof ActiveClassChangedError) {
      return buildImportFailure(
        preview,
        "Choose a class before importing students."
      );
    }

    if (isUniqueConstraintError(error)) {
      return buildImportFailure(
        preview,
        "One of these students now matches an existing roster record. Preview again before saving."
      );
    }

    captureOperationalError("roster.import", error);
    return buildImportFailure(preview, "Failed to import roster.");
  }
}
