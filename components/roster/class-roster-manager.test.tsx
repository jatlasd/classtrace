/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createRosterStudent: vi.fn(),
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
  createRosterStudent: mocks.createRosterStudent,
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
  it("shows a newly created student immediately and refreshes authoritative data", async () => {
    const createdStudent = {
      id: "student_mary",
      displayName: "Mary",
      mentionHandle: "mary",
      schoolLocalId: null,
      classGroupId: "class_reading",
      classGroupName: "Reading",
      hasActiveClass: true,
      createdAt: new Date("2026-07-20T14:00:00.000Z"),
    };
    mocks.createRosterStudent.mockResolvedValue({
      success: true,
      student: createdStudent,
    });

    render(
      <ClassRosterManager
        classGroupId="class_reading"
        className="Reading"
        initialStudents={[]}
        activeClasses={[{ id: "class_reading", name: "Reading" }]}
        existingImportStudents={[]}
      />
    );

    expect(screen.getByText("No students in this class yet.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Student name"), {
      target: { value: "Mary" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add student" }));

    await waitFor(() => {
      expect(screen.getByRole("link", { name: "Open Mary timeline" })).toBeTruthy();
    });
    expect(screen.queryByText("No students in this class yet.")).toBeNull();
    expect(mocks.createRosterStudent).toHaveBeenCalledWith({
      displayName: "Mary",
      mentionHandle: "mary",
      classGroupId: "class_reading",
      schoolLocalId: undefined,
    });
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  function renderClass() {
    render(
      <ClassRosterManager
        classGroupId="reading"
        className="Reading"
        initialStudents={[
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
        existingImportStudents={[{ mentionHandle: "mary", schoolLocalId: null }]}
      />
    );
  }

  it("keeps unfinished entries across tools and requires a fresh, valid preview to import", async () => {
    renderClass();
    const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
    click("Add student form");
    fireEvent.change(screen.getByLabelText("Student name"), { target: { value: "Nina" } });
    click("Paste list");
    const list = screen.getByLabelText("Roster list");
    fireEvent.change(list, { target: { value: "Mary" } });
    click("Preview");
    expect(list.getAttribute("aria-invalid")).toBe("true");
    expect(screen.queryByRole("button", { name: "Save import" })).toBeNull();
    fireEvent.change(list, { target: { value: "Rowan" } });
    click("Preview");
    expect(screen.getByText("1 student ready to save.")).toBeTruthy();
    click("Add student form");
    expect((screen.getByLabelText("Student name") as HTMLInputElement).value).toBe("Nina");
    click("Paste list");
    expect((list as HTMLTextAreaElement).value).toBe("Rowan");
    fireEvent.change(list, { target: { value: "Rowan\nStacy" } });
    expect(screen.queryByRole("button", { name: "Save import" })).toBeNull();
    expect(mocks.importRosterStudents).not.toHaveBeenCalled();
    mocks.importRosterStudents.mockResolvedValue({ success: true, importedCount: 2 });
    click("Preview");
    click("Save import");
    await screen.findByText("2 students added to Reading.");
    expect(mocks.importRosterStudents).toHaveBeenCalledExactlyOnceWith({
      rosterText: "Rowan\nStacy",
      classGroupId: "reading",
    });
  });

  it("returns focus after cancellation and only deletes the named student on confirmation", async () => {
    renderClass();
    fireEvent.click(screen.getByRole("button", { name: "Manage student Mary" }));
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
    fireEvent.click(screen.getByRole("button", { name: "Manage student Mary" }));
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
