// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import RosterPage from "./page";

const mocks = vi.hoisted(() => ({
  groups: vi.fn(),
  students: vi.fn().mockResolvedValue([]),
  restoreStudent: vi.fn(),
  restoreClass: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("@/actions/classes", () => ({
  archiveClassGroup: vi.fn(),
  createClassGroup: vi.fn(),
  createClassWithStudents: vi.fn(),
  renameClassGroup: vi.fn(),
  restoreClassGroup: mocks.restoreClass,
}));
vi.mock("@/actions/roster", () => ({
  archiveRosterStudent: vi.fn(),
  deleteRosterStudent: vi.fn(),
  importRosterStudents: vi.fn(),
  restoreRosterStudent: mocks.restoreStudent,
}));
vi.mock("@/lib/auth/get-current-workspace", () => ({
  getCurrentAppWorkspace: async () => ({ workspaceId: "workspace" }),
}));
vi.mock("@/lib/classes/class-groups", () => ({
  listActiveClassGroupsForWorkspace: mocks.groups,
  listArchivedClassGroupsForWorkspace: async () => [{ id: "math", name: "Math" }],
}));
vi.mock("@/lib/students/roster-students", () => ({
  getActiveRosterForWorkspace: async () => ({ students: await mocks.students(), readyForCapture: false }),
}));
vi.mock("@/lib/students/student-evidence-activity", () => ({
  listStudentEvidenceActivityForWorkspace: async () => new Map([
    ["student_mary", {
      evidenceCount: 3,
      lastEvidenceDate: "2026-06-15T12:00:00Z",
      lastEvidence: "read a full page",
      isQuiet: true,
    }],
  ]),
}));
vi.mock("@/lib/students/archived-roster-students", () => ({
  listArchivedRosterStudentsForWorkspace: async () => [
    { id: "student_nina", displayName: "Nina", mentionHandle: "nina", schoolLocalId: "N-1", hasActiveClass: false },
  ],
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Students", () => {
  it("shows each student with what was last saved about them", async () => {
    mocks.groups.mockResolvedValue([{ id: "one", name: "Reading" }]);
    mocks.students.mockResolvedValueOnce([
      {
        id: "student_mary",
        displayName: "Mary",
        mentionHandle: "mary",
        classGroupId: "one",
        hasActiveClass: true,
      },
      {
        id: "student_jeff",
        displayName: "Jeff",
        mentionHandle: "jeff",
        classGroupId: null,
        hasActiveClass: false,
      },
    ]);
    render(await RosterPage({}));

    const row = screen.getByRole("link", { name: /Mary.*read a full page.*3 saved/ });
    expect(row.getAttribute("href")).toBe("/app/students/student_mary");
    expect(row.querySelector("time")?.dateTime).toBe("2026-06-15T12:00:00Z");
    expect(
      screen.getByRole("heading", { name: "These students need a class" })
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Edit Jeff" })).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Archived classes and students" })
    ).toBeTruthy();
  });

  it("shows only the selected class but checks import conflicts across the entire roster", async () => {
    mocks.groups.mockResolvedValue([
      { id: "one", name: "Reading" },
      { id: "two", name: "Writing" },
    ]);
    mocks.students.mockResolvedValueOnce([
      {
        id: "mary",
        displayName: "Mary",
        mentionHandle: "mary",
        classGroupId: "one",
        hasActiveClass: true,
      },
      {
        id: "stacy",
        displayName: "Stacy",
        mentionHandle: "stacy",
        classGroupId: "two",
        hasActiveClass: true,
      },
    ]);
    render(
      await RosterPage({ searchParams: Promise.resolve({ classId: "one" }) })
    );
    expect(
      screen.getByRole("link", { name: "Open Mary timeline" })
    ).toBeTruthy();
    expect(
      screen.queryByRole("link", { name: "Open Stacy timeline" })
    ).toBeNull();
    const list = screen.getByLabelText("Students, one per line");
    for (const value of ["Stacy", "Nina", "Iris, iris, N-1"]) {
      fireEvent.change(list, { target: { value } });
      fireEvent.click(screen.getByRole("button", { name: "Add to class" }));
      expect(list.getAttribute("aria-invalid")).toBe("true");
    }
  });

  it("keeps an unavailable class out of the management view", async () => {
    mocks.groups.mockResolvedValue([{ id: "one", name: "Reading" }]);
    render(
      await RosterPage({ searchParams: Promise.resolve({ classId: "other" }) })
    );
    expect(screen.getByText("This class could not be opened.")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Add to class" })
    ).toBeNull();
  });

  it("keeps the archive reachable when there are no active classes", async () => {
    mocks.groups.mockResolvedValue([]);
    render(await RosterPage({}));
    expect(screen.getByRole("link", { name: "Open the archive" }).getAttribute("href")).toBe(
      "/app/roster?view=archived"
    );
    expect(screen.getByRole("button", { name: "Create class" })).toBeTruthy();
    cleanup();
    render(await RosterPage({ searchParams: Promise.resolve({ view: "archived" }) }));
    expect(screen.getByText(/Create or restore a class/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Restore student Nina" })).toBeNull();
    mocks.restoreClass.mockResolvedValue({ success: true });
    fireEvent.click(screen.getByRole("button", { name: "Restore Math" }));
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalledOnce());
    expect(mocks.restoreClass).toHaveBeenCalledExactlyOnceWith({ classGroupId: "math" });
  });

  it("restores only the chosen student to the selected active class", async () => {
    mocks.groups.mockResolvedValue([
      { id: "one", name: "Reading" },
      { id: "two", name: "Writing" },
    ]);
    mocks.restoreStudent.mockResolvedValue({ success: true });
    render(await RosterPage({ searchParams: Promise.resolve({ view: "archived" }) }));
    expect(mocks.groups).toHaveBeenCalledWith("workspace");
    fireEvent.change(screen.getByRole("combobox", { name: "Restore to class" }), {
      target: { value: "two" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Restore student Nina" }));
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalledOnce());
    expect(mocks.restoreStudent).toHaveBeenCalledExactlyOnceWith({
      studentId: "student_nina",
      classGroupId: "two",
    });
  });
});
