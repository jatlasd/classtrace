/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  refresh: vi.fn(),
  importRosterStudents: vi.fn(),
  archiveRosterStudent: vi.fn(),
  deleteRosterStudent: vi.fn(),
  discardMatching: vi.fn(),
  lockedDrafts: 0,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mocks.refresh }),
}));
vi.mock("@/actions/roster", () => ({
  importRosterStudents: mocks.importRosterStudents,
  archiveRosterStudent: mocks.archiveRosterStudent,
  deleteRosterStudent: mocks.deleteRosterStudent,
}));
vi.mock("@/actions/classes", () => ({}));
vi.mock("@/lib/drafts/page-draft-store", () => ({
  getOpenDraftStore: () => ({
    discardMatching: mocks.discardMatching,
    getSnapshot: () => ({ lockedDrafts: mocks.lockedDrafts }),
  }),
}));

import { createDraftContent } from "@/lib/drafts/draft-content";
import { ClassRosterManager } from "./class-roster-manager";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("ClassRosterManager", () => {
  function renderClass() {
    render(
      <ClassRosterManager
        classGroupId="reading"
        className="Reading"
        students={[
          {
            id: "student_mary",
            displayName: "Mary",
            mentionHandle: "mary",
            schoolLocalId: null,
            classGroupId: "reading",
            classGroupName: "Reading",
            hasActiveClass: true,
            createdAt: new Date("2026-07-20T14:00:00.000Z"),
          },
        ]}
        activeClasses={[{ id: "reading", name: "Reading" }]}
        existingStudents={[{ mentionHandle: "mary", schoolLocalId: null }]}
      />
    );
  }

  const names = () =>
    screen.getByLabelText("Students, one per line") as HTMLTextAreaElement;
  const write = (value: string) =>
    fireEvent.change(names(), { target: { value } });
  const add = () =>
    fireEvent.click(screen.getByRole("button", { name: "Add to class" }));

  it("adds one student or several from the same box, and refreshes the list", async () => {
    mocks.importRosterStudents.mockResolvedValue({ success: true });
    renderClass();

    write("Rowan");
    expect(screen.getByText("In notes you’ll write @rowan.")).toBeTruthy();
    add();
    await screen.findByText("Rowan was added.");
    expect(names().value).toBe("");

    write("Stacy\nTessa, tess, T-9");
    expect(screen.queryByText("Rowan was added.")).toBeNull();
    add();
    await screen.findByText("2 students were added.");
    expect(mocks.importRosterStudents.mock.calls).toEqual([
      [{ rosterText: "Rowan", classGroupId: "reading" }],
      [{ rosterText: "Stacy\nTessa, tess, T-9", classGroupId: "reading" }],
    ]);
    expect(mocks.refresh).toHaveBeenCalledTimes(2);
  });

  it("says which line to fix before saving anything, and keeps what was written", () => {
    renderClass();
    add();
    expect(screen.getByRole("alert").textContent).toBe("Write at least one name.");

    write("Rowan\nMary");
    expect(screen.queryByRole("alert")).toBeNull();
    add();
    expect(screen.getByRole("alert").textContent).toMatch(/^Line 2: @mary/);
    expect(names().getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(names());
    expect(names().value).toBe("Rowan\nMary");
    expect(mocks.importRosterStudents).not.toHaveBeenCalled();
  });

  it("explains a student the server turned down", async () => {
    mocks.importRosterStudents.mockResolvedValue({
      success: false,
      error: "This class is archived.",
      preview: { hasErrors: false, invalidRows: [] },
    });
    renderClass();
    write("Rowan");
    add();
    expect((await screen.findByRole("alert")).textContent).toBe(
      "This class is archived."
    );
    expect(names().value).toBe("Rowan");
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  it("returns focus after cancellation and only deletes the named student on confirmation", async () => {
    renderClass();
    fireEvent.click(screen.getByRole("button", { name: "Edit Mary" }));
    const archive = screen.getByRole("button", { name: "Archive student Mary" });
    fireEvent.click(archive);
    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });
    expect(document.activeElement).toBe(archive);
    expect(mocks.archiveRosterStudent).not.toHaveBeenCalled();
    const remove = screen.getByRole("button", { name: "Delete student Mary" });
    fireEvent.click(remove);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("alertdialog").textContent).toContain(
      "try to delete matching drafts it has loaded"
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(document.activeElement).toBe(remove);
    expect(mocks.deleteRosterStudent).not.toHaveBeenCalled();
    fireEvent.click(remove);
    mocks.deleteRosterStudent.mockResolvedValue({ success: false, error: "Could not delete." });
    fireEvent.click(screen.getByRole("button", { name: "Permanently delete student Mary" }));
    expect(mocks.deleteRosterStudent).toHaveBeenCalledExactlyOnceWith({
      studentId: "student_mary",
    });
    const error = await screen.findByRole("alert");
    await waitFor(() => expect(document.activeElement).toBe(error));
    expect(mocks.discardMatching).not.toHaveBeenCalled();
  });

  it("deletes the drafts about a deleted student from this browser", async () => {
    mocks.lockedDrafts = 2;
    renderClass();
    fireEvent.click(screen.getByRole("button", { name: "Edit Mary" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete student Mary" }));
    expect(screen.getByRole("alertdialog").textContent).toContain(
      "Drafts this browser can’t open are not deleted."
    );
    mocks.lockedDrafts = 0;

    mocks.deleteRosterStudent.mockResolvedValue({ success: true });
    fireEvent.click(screen.getByRole("button", { name: "Permanently delete student Mary" }));
    await waitFor(() => expect(mocks.discardMatching).toHaveBeenCalledOnce());
    const [isAboutMary] = mocks.discardMatching.mock.calls[0];
    const draft = (rawNote: string, rosterStudentId: string | null = null) =>
      createDraftContent({ rawNote, rosterStudentId, capturedAt: 0, photoId: null });
    expect(isAboutMary(draft("read aloud", "student_mary"))).toBe(true);
    expect(isAboutMary(draft("@mary read aloud"))).toBe(true);
    expect(isAboutMary(draft("@mary read aloud", "student_jeff"))).toBe(false);
    expect(isAboutMary(draft("@mary helped @Tessa"))).toBe(false);
    expect(isAboutMary(draft("read aloud"))).toBe(false);
  });
});
