import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));

import { createClassWithStudentsForWorkspace } from "@/lib/classes/create-class-with-students";
import { Prisma } from "@/lib/generated/prisma/client";

const database = {
  listExistingStudents: vi.fn(),
  createAtomically: vi.fn(),
};
const create = (input: { name?: unknown; rosterText?: unknown }) =>
  createClassWithStudentsForWorkspace(
    { workspaceId: "workspace_1", name: "Reading", rosterText: "Mary", ...input },
    database
  );

describe("createClassWithStudentsForWorkspace", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    database.listExistingStudents.mockResolvedValue([]);
    database.createAtomically.mockResolvedValue({ classGroupId: "class_1" });
  });

  it("saves a class and everyone in it together, in one workspace", async () => {
    await expect(
      create({ name: "  3rd  period ", rosterText: "Mary Lee\nMary Stone\nNina, nina, N-1" })
    ).resolves.toEqual({ success: true, classGroupId: "class_1", studentCount: 3 });

    expect(database.listExistingStudents).toHaveBeenCalledExactlyOnceWith("workspace_1");
    expect(database.createAtomically).toHaveBeenCalledExactlyOnceWith({
      workspaceId: "workspace_1",
      name: "3rd period",
      nameKey: "3rd period",
      students: [
        { displayName: "Mary Lee", mentionHandle: "maryl", schoolLocalId: null },
        { displayName: "Mary Stone", mentionHandle: "marys", schoolLocalId: null },
        { displayName: "Nina", mentionHandle: "nina", schoolLocalId: "N-1" },
      ],
    });
  });

  it.each([
    [{ name: "  " }, "name"],
    [{ name: 7 }, "name"],
    [{ rosterText: "" }, "students"],
    [{ rosterText: ["Mary"] }, "students"],
    [{ rosterText: "Mary\nMary" }, "students"],
  ])("saves nothing for %j and says which field to fix", async (input, field) => {
    await expect(create(input)).resolves.toMatchObject({ success: false, field });
    expect(database.createAtomically).not.toHaveBeenCalled();
  });

  it("names the line whose @ name is already taken, even by an archived student", async () => {
    database.listExistingStudents.mockResolvedValue([
      { mentionHandle: "nina", schoolLocalId: null },
    ]);
    await expect(create({ rosterText: "Mary\nNina" })).resolves.toEqual({
      success: false,
      field: "students",
      error: "Line 2: @nina is already on your roster. Change this name or remove the line.",
    });
  });

  it("explains a name taken in the meantime and passes on any other failure", async () => {
    database.createAtomically.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError("taken", { code: "P2002", clientVersion: "7" })
    );
    await expect(create({})).resolves.toMatchObject({ success: false, field: "name" });

    database.createAtomically.mockRejectedValueOnce(new Error("offline"));
    await expect(create({})).rejects.toThrow("offline");
  });
});
