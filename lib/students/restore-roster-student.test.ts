import { beforeEach, describe, expect, it, vi } from "vitest";
import { restoreRosterStudentForWorkspace } from "./restore-roster-student";

const mocks = vi.hoisted(() => ({
  findStudent: vi.fn(),
  findClass: vi.fn(),
  restore: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    rosterStudent: { findFirst: mocks.findStudent },
    $transaction: (run: (transaction: unknown) => Promise<unknown>) =>
      run({
        classGroup: { findFirst: mocks.findClass },
        rosterStudent: { updateMany: mocks.restore },
      }),
  },
}));

const request = {
  workspaceId: "workspace_1",
  input: { studentId: " student_mary ", classGroupId: " class_reading " },
};

describe("restoreRosterStudentForWorkspace", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.findStudent.mockResolvedValue({ id: "student_mary" });
    mocks.findClass.mockResolvedValue({ id: "class_reading" });
    mocks.restore.mockResolvedValue({ count: 1 });
  });

  it("checks the active owned class in the transaction and scopes the write", async () => {
    const result = await restoreRosterStudentForWorkspace(request);
    const where = {
      id: "student_mary",
      workspaceId: "workspace_1",
      archivedAt: { not: null },
    };
    expect(mocks.findStudent).toHaveBeenCalledWith({
      where,
      select: { id: true },
    });
    expect(mocks.findClass).toHaveBeenCalledWith({
      where: {
        id: "class_reading",
        workspaceId: "workspace_1",
        archivedAt: null,
      },
      select: { id: true },
    });
    expect(mocks.restore).toHaveBeenCalledWith({
      where,
      data: { classGroupId: "class_reading", archivedAt: null },
    });
    expect(result).toEqual({ success: true, studentId: "student_mary" });
  });

  it("requires an archived owned student before looking up the class", async () => {
    mocks.findStudent.mockResolvedValue(null);
    expect(await restoreRosterStudentForWorkspace(request)).toEqual({
      success: false,
      error: "This archived student could not be found.",
    });
    expect(mocks.findClass).not.toHaveBeenCalled();
    expect(mocks.restore).not.toHaveBeenCalled();
  });

  it("does not restore into a missing, archived, or foreign class", async () => {
    mocks.findClass.mockResolvedValue(null);
    expect(await restoreRosterStudentForWorkspace(request)).toEqual({
      success: false,
      error: "Choose an active class before restoring this student.",
    });
    expect(mocks.restore).not.toHaveBeenCalled();
  });

  it("handles an archived student becoming unavailable during restore", async () => {
    mocks.restore.mockResolvedValue({ count: 0 });
    expect(await restoreRosterStudentForWorkspace(request)).toEqual({
      success: false,
      error: "This archived student could not be found.",
    });
  });
});
