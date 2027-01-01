// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StudentQuickJumpProvider } from "@/components/students/student-quick-jump";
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
  createClassWithStudents: vi.fn(),
  restoreClassGroup: mocks.restoreClass,
}));
vi.mock("@/actions/roster", () => ({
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
    ["student_mary", { evidenceCount: 3, lastEvidenceDate: "2026-06-15T12:00:00Z" }],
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
  it("labels the saved count and most recent observation for each student", async () => {
    mocks.groups.mockResolvedValue([{ id: "one", name: "Reading" }]);
    mocks.students.mockResolvedValueOnce([{
      id: "student_mary", displayName: "Mary", mentionHandle: "mary",
      classGroupId: "one", hasActiveClass: true,
    }]);
    render(
      <StudentQuickJumpProvider
        students={[{ id: "student_mary", displayName: "Mary", mentionHandle: "mary", classGroupName: "Reading", schoolLocalId: null }]}
      >
        {await RosterPage({})}
      </StudentQuickJumpProvider>
    );
    expect(screen.getByText("Saved observations")).toBeTruthy();
    expect(screen.getByText("Last observation")).toBeTruthy();
    const row = screen.getByRole("link", { name: /Mary.*3 saved observations.*Last noted/ });
    expect(row.querySelector("time")?.dateTime).toBe("2026-06-15T12:00:00Z");
    expect(screen.getByRole("combobox", { name: "Find a student" })).toBeTruthy();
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
    fireEvent.click(screen.getByRole("button", { name: "Paste list" }));
    const list = screen.getByLabelText("Roster list");
    for (const value of ["Stacy", "Nina", "Iris, iris, N-1"]) {
      fireEvent.change(list, { target: { value } });
      fireEvent.click(screen.getByRole("button", { name: "Preview" }));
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
      screen.queryByRole("button", { name: "Add student form" })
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
