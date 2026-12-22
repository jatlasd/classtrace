import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    rosterStudent: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    classGroup: {
      findFirst: vi.fn(),
    },
  },
}));

import {
  createRosterStudentForWorkspace,
  updateRosterStudentForWorkspace,
  getActiveRosterForWorkspace,
  type RosterStudentDatabase,
} from "@/lib/students/roster-students";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

function buildRecord(overrides: {
  id: string;
  workspaceId: string;
  displayName: string;
  mentionHandle: string;
  classGroupId?: string | null;
  classGroupName?: string | null;
  archivedAt?: Date | null;
}) {
  const now = new Date("2026-06-15T12:00:00.000Z");

  return {
    id: overrides.id,
    workspaceId: overrides.workspaceId,
    classGroupId: overrides.classGroupId ?? null,
    displayName: overrides.displayName,
    mentionHandle: overrides.mentionHandle,
    schoolLocalId: null,
    createdAt: now,
    updatedAt: now,
    archivedAt: overrides.archivedAt ?? null,
    classGroup: overrides.classGroupName
      ? { name: overrides.classGroupName, archivedAt: null }
      : null,
  };
}

function buildClassGroup() {
  return {
    id: "class_reading",
  };
}

const unusedRosterStudentUpdate: RosterStudentDatabase["rosterStudent"]["updateMany"] =
  async () => ({ count: 0 });

describe("roster student database helpers", () => {
  it("lists only active roster students scoped to the workspace", async () => {
    const calls: unknown[] = [];
    const database = {
      rosterStudent: {
        updateMany: unusedRosterStudentUpdate,
        findMany: async (args) => {
          calls.push(args);
          return [buildRecord({ id: "student_1", workspaceId: "workspace_1", displayName: "Mary", mentionHandle: "mary" })];
        },
        findFirst: async () => null,
        create: async () => buildRecord({ id: "unused", workspaceId: "workspace_1", displayName: "Unused", mentionHandle: "unused" }),
      },
      classGroup: {
        findFirst: async () => null,
      },
    } satisfies RosterStudentDatabase;

    const { students, readyForCapture } = await getActiveRosterForWorkspace("workspace_1", database);

    expect(calls).toEqual([
      {
        where: { workspaceId: "workspace_1", archivedAt: null },
        orderBy: [{ displayName: "asc" }, { createdAt: "asc" }],
        include: { classGroup: { select: { name: true, archivedAt: true } } },
      },
    ]);
    expect(readyForCapture).toBe(false);
    expect(students).toEqual([
      {
        id: "student_1",
        displayName: "Mary",
        mentionHandle: "mary",
        schoolLocalId: null,
        classGroupId: null,
        classGroupName: null,
        hasActiveClass: false,
        createdAt: new Date("2026-06-15T12:00:00.000Z"),
      },
    ]);
  });

  it("blocks duplicate handles inside the workspace before create", async () => {
    let createCalled = false;
    const database = {
      rosterStudent: {
        updateMany: unusedRosterStudentUpdate,
        findMany: async () => [],
        findFirst: async () =>
          buildRecord({
            id: "student_existing",
            workspaceId: "workspace_1",
            displayName: "Jeremy",
            mentionHandle: "jeremy",
          }),
        create: async () => {
          createCalled = true;
          return buildRecord({
            id: "student_created",
            workspaceId: "workspace_1",
            displayName: "Jeremy",
            mentionHandle: "jeremy",
          });
        },
      },
      classGroup: {
        findFirst: async () => buildClassGroup(),
      },
    } satisfies RosterStudentDatabase;

    const result = await createRosterStudentForWorkspace(
      {
        workspaceId: "workspace_1",
        displayName: "Jeremy",
        mentionHandle: "@Jeremy",
        classGroupId: "class_reading",
      },
      database
    );

    expect(result).toEqual({
      success: false,
      error: "A student with this handle already exists on your roster.",
    });
    expect(createCalled).toBe(false);
  });

  it("creates a roster student with normalized handle inside the workspace", async () => {
    const createCalls: unknown[] = [];
    const database = {
      rosterStudent: {
        updateMany: unusedRosterStudentUpdate,
        findMany: async () => [],
        findFirst: async () => null,
        create: async (args) => {
          createCalls.push(args);
          return buildRecord({
            id: "student_created",
            workspaceId: "workspace_1",
            displayName: "Stacy",
            mentionHandle: "stacy",
            classGroupId: "class_reading",
            classGroupName: "Reading",
          });
        },
      },
      classGroup: {
        findFirst: async () => buildClassGroup(),
      },
    } satisfies RosterStudentDatabase;

    const result = await createRosterStudentForWorkspace(
      {
        workspaceId: "workspace_1",
        displayName: " Stacy ",
        mentionHandle: "@Stacy",
        classGroupId: "class_reading",
      },
      database
    );

    expect(createCalls).toEqual([
      {
        data: {
          workspaceId: "workspace_1",
          displayName: "Stacy",
          mentionHandle: "stacy",
          classGroupId: "class_reading",
          schoolLocalId: undefined,
        },
        include: { classGroup: { select: { name: true, archivedAt: true } } },
      },
    ]);
    expect(result).toEqual({
      success: true,
      student: {
        id: "student_created",
        displayName: "Stacy",
        mentionHandle: "stacy",
        schoolLocalId: null,
        classGroupId: "class_reading",
        classGroupName: "Reading",
        hasActiveClass: true,
        createdAt: new Date("2026-06-15T12:00:00.000Z"),
      },
    });
  });

  it("requires a valid active class before creating a roster student", async () => {
    let createCalled = false;
    const database = {
      rosterStudent: {
        updateMany: unusedRosterStudentUpdate,
        findMany: async () => [],
        findFirst: async () => null,
        create: async () => {
          createCalled = true;
          return buildRecord({
            id: "student_created",
            workspaceId: "workspace_1",
            displayName: "Mary",
            mentionHandle: "mary",
          });
        },
      },
      classGroup: {
        findFirst: async () => null,
      },
    } satisfies RosterStudentDatabase;

    const missingClassResult = await createRosterStudentForWorkspace(
      {
        workspaceId: "workspace_1",
        displayName: "Mary",
        mentionHandle: "mary",
        classGroupId: " ",
      },
      database
    );
    const unownedClassResult = await createRosterStudentForWorkspace(
      {
        workspaceId: "workspace_1",
        displayName: "Mary",
        mentionHandle: "mary",
        classGroupId: "class_other",
      },
      database
    );

    expect(missingClassResult).toEqual({
      success: false,
      error: "Choose a class before saving this student.",
    });
    expect(unownedClassResult).toEqual({
      success: false,
      error: "This class could not be found in your workspace.",
    });
    expect(createCalled).toBe(false);
  });

  it("rejects oversized roster fields before database access", async () => {
    let databaseCalled = false;
    const database = {
      rosterStudent: {
        findMany: async () => {
          databaseCalled = true;
          return [];
        },
        findFirst: async () => {
          databaseCalled = true;
          return null;
        },
        create: async () => {
          databaseCalled = true;
          return buildRecord({
            id: "unused",
            workspaceId: "workspace_1",
            displayName: "Unused",
            mentionHandle: "unused",
          });
        },
        updateMany: async () => {
          databaseCalled = true;
          return { count: 0 };
        },
      },
      classGroup: {
        findFirst: async () => {
          databaseCalled = true;
          return null;
        },
      },
    } satisfies RosterStudentDatabase;

    const result = await createRosterStudentForWorkspace(
      {
        workspaceId: "workspace_1",
        displayName: "M".repeat(INPUT_LIMITS.displayName + 1),
        mentionHandle: "mary",
        classGroupId: "class_reading",
      },
      database
    );

    expect(result).toEqual({
      success: false,
      error: `Display name must be ${INPUT_LIMITS.displayName} characters or fewer.`,
    });
    expect(databaseCalled).toBe(false);
  });

  it("blocks duplicate school/local IDs inside the workspace before create", async () => {
    let createCalled = false;
    const findFirstCalls: unknown[] = [];
    const database = {
      rosterStudent: {
        updateMany: unusedRosterStudentUpdate,
        findMany: async () => [],
        findFirst: async (args) => {
          findFirstCalls.push(args);

          if (
            typeof args.where === "object" &&
            args.where !== null &&
            "schoolLocalId" in args.where
          ) {
            return buildRecord({
              id: "student_existing",
              workspaceId: "workspace_1",
              displayName: "Jeff",
              mentionHandle: "jeff",
            });
          }

          return null;
        },
        create: async () => {
          createCalled = true;
          return buildRecord({
            id: "student_created",
            workspaceId: "workspace_1",
            displayName: "Mary",
            mentionHandle: "mary",
          });
        },
      },
      classGroup: {
        findFirst: async () => buildClassGroup(),
      },
    } satisfies RosterStudentDatabase;

    const result = await createRosterStudentForWorkspace(
      {
        workspaceId: "workspace_1",
        displayName: "Mary",
        mentionHandle: "mary",
        classGroupId: "class_reading",
        schoolLocalId: " local-1 ",
      },
      database
    );

    expect(findFirstCalls).toContainEqual({
      where: {
        workspaceId: "workspace_1",
        mentionHandle: "mary",
        archivedAt: null,
      },
      include: { classGroup: { select: { name: true, archivedAt: true } } },
    });
    expect(findFirstCalls).toContainEqual({
      where: {
        workspaceId: "workspace_1",
        schoolLocalId: "local-1",
      },
      include: { classGroup: { select: { name: true, archivedAt: true } } },
    });
    expect(result).toEqual({
      success: false,
      error: "A student with this school/local ID already exists on your roster.",
    });
    expect(createCalled).toBe(false);
  });

  it("maps school/local ID unique constraint errors to school/local ID copy", async () => {
    const database = {
      rosterStudent: {
        updateMany: unusedRosterStudentUpdate,
        findMany: async () => [],
        findFirst: async () => null,
        create: async () => {
          throw {
            code: "P2002",
            meta: { target: ["workspaceId", "schoolLocalId"] },
          };
        },
      },
      classGroup: {
        findFirst: async () => buildClassGroup(),
      },
    } satisfies RosterStudentDatabase;

    const result = await createRosterStudentForWorkspace(
      {
        workspaceId: "workspace_1",
        displayName: "Mary",
        mentionHandle: "mary",
        classGroupId: "class_reading",
        schoolLocalId: "local-1",
      },
      database
    );

    expect(result).toEqual({
      success: false,
      error: "A student with this school/local ID already exists on your roster.",
    });
  });

  it("requires a nonempty roster with every student in an active class", async () => {
    const student = buildRecord({
      id: "mary",
      workspaceId: "workspace_1",
      displayName: "Mary",
      mentionHandle: "mary",
      classGroupId: "reading",
      classGroupName: "Reading",
    });
    const findMany = vi
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([student])
      .mockResolvedValueOnce([
        student,
        {
          ...student,
          id: "stacy",
          classGroup: { name: "Writing", archivedAt: new Date() },
        },
      ]);
    const database = {
      rosterStudent: {
        findMany,
        findFirst: vi.fn(),
        create: vi.fn(),
        updateMany: vi.fn(),
      },
      classGroup: { findFirst: vi.fn() },
    };
    for (const readyForCapture of [false, true, false]) {
      await expect(
        getActiveRosterForWorkspace("workspace_1", database)
      ).resolves.toMatchObject({ readyForCapture });
    }
  });
});

describe("updating a roster student", () => {
  const input = {
    studentId: "mary",
    workspaceId: "workspace_1",
    displayName: "Mary",
    mentionHandle: "mary",
    classGroupId: "reading",
    schoolLocalId: "M-1",
  };
  const student = buildRecord({
    ...input,
    id: input.studentId,
    classGroupName: "Reading",
  });

  function setup() {
    return {
      rosterStudent: {
        findMany: vi.fn(),
        findFirst: vi.fn().mockResolvedValue(student),
        create: vi.fn(),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      classGroup: { findFirst: vi.fn().mockResolvedValue({ id: "reading" }) },
    };
  }

  it("allows unchanged identifiers and scopes the update to the owned active student", async () => {
    const database = setup();
    const where = { id: "mary", workspaceId: "workspace_1", archivedAt: null };
    await expect(
      updateRosterStudentForWorkspace(input, database)
    ).resolves.toMatchObject({ success: true });
    expect(database.rosterStudent.findFirst).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ where })
    );
    expect(database.rosterStudent.updateMany).toHaveBeenCalledWith({
      where,
      data: {
        displayName: "Mary",
        mentionHandle: "mary",
        classGroupId: "reading",
        schoolLocalId: "M-1",
      },
    });
    await updateRosterStudentForWorkspace(
      { ...input, schoolLocalId: " " },
      database
    );
    expect(database.rosterStudent.updateMany).toHaveBeenLastCalledWith({
      where,
      data: expect.objectContaining({ schoolLocalId: null }),
    });
  });

  it.each(["handle", "school/local ID"])(
    "rejects another student's %s",
    async (field) => {
      const database = setup();
      database.rosterStudent.findFirst.mockResolvedValueOnce(student);
      if (field === "school/local ID")
        database.rosterStudent.findFirst.mockResolvedValueOnce(student);
      database.rosterStudent.findFirst.mockResolvedValueOnce({
        ...student,
        id: "stacy",
      });
      const result = await updateRosterStudentForWorkspace(input, database);
      expect(result).toMatchObject({
        success: false,
        error: expect.stringContaining(field),
      });
      expect(database.rosterStudent.updateMany).not.toHaveBeenCalled();
    }
  );
});
